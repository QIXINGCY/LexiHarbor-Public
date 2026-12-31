using System.Diagnostics;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace LexiHarbor;

static class Resources
{
#if DEBUG
    public static readonly string Root = Guid.TryParse(Environment.GetEnvironmentVariable("LEXIHARBOR_TEST_ID"),out var id)
        ? Path.Combine(Path.GetTempPath(),"LexiHarborPublicTest",id.ToString("N")) : UserRoot();
#else
    public static readonly string Root = UserRoot();
#endif
    static string UserRoot()=>Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"LexiHarborPublic");
    public static readonly string Scripts = Path.Combine(AppContext.BaseDirectory,"scripts");
    public static readonly string Packs = Path.Combine(Root,"packs");
    static readonly string Runtime = Path.Combine(Root,"runtime312");
    public static readonly string Interpreter = Path.Combine(Runtime,"python.exe");
    static readonly string Cache = Path.Combine(Root,"cache");
    record Spec(string url, string sha256, long size, bool book=false);
    static readonly Dictionary<string,Spec> Files = JsonSerializer.Deserialize<Dictionary<string,Spec>>(
        File.ReadAllText(Path.Combine(Scripts,"sources.json")))!;
    static readonly Dictionary<string,string[]> Groups = new(){
        ["decks"]=["cet6-outline","IELTS_order","TOEFL_order"],
        ["dictionary"]=["dictionary"],["speech"]=["vosk"],
        ["translation"]=["mt","ctranslate2","sentencepiece"],
        ["grammar"]=["parser","ufal.udpipe"],["bible"]=["engwebp","cmn-cu89s"]
    };
    static readonly HttpClient Client = new(new HttpClientHandler{AutomaticDecompression=System.Net.DecompressionMethods.All}){
        Timeout=TimeSpan.FromMinutes(8)
    };
    static Resources(){
        Client.DefaultRequestHeaders.UserAgent.ParseAdd("LexiHarbor/1.8");
        foreach(var entry in Files.Where(e=>e.Value.book))Groups.Add(entry.Key,[entry.Key]);
    }
    public static bool Has(string key)=>Groups.ContainsKey(key)&&File.Exists(Path.Combine(Packs,key,".ready"));
    // GitHub's Contents API and raw host serve the same pinned file.
    static string[] Locations(Spec spec){
        var u=new Uri(spec.url);
        if(u.Scheme!=Uri.UriSchemeHttps)throw new InvalidDataException("资源地址必须为 HTTPS。");
        if(u.Host!="raw.githubusercontent.com")return [spec.url];
        var path=u.AbsolutePath.TrimStart('/').Split('/',4);
        return [$"https://api.github.com/repos/{path[0]}/{path[1]}/contents/{path[3]}?ref={path[2]}",spec.url];
    }
    public static object Status()=>Groups.Select(g=>new{key=g.Key,ready=Has(g.Key),bytes=g.Value.Sum(k=>Files[k].size),
        urls=g.Value.SelectMany(k=>Locations(Files[k])).ToArray()}).ToArray();

    static async Task<bool> Valid(string file,Spec source,CancellationToken ct){
        if(!File.Exists(file))return false;
        long size=new FileInfo(file).Length;
        if(source.book)return size>0&&size<=source.size+2_000_000; // logical hashes verified in install.py
        if(size!=source.size)return false;
        await using var stream=File.OpenRead(file);
        return Convert.ToHexStringLower(await SHA256.HashDataAsync(stream,ct))==source.sha256;
    }

    static async Task Download(string key,Action<string> progress,CancellationToken ct){
        var spec=Files[key];
        var file=Path.Combine(Cache,key);
        if(!spec.book&&await Valid(file,spec,ct))return;
        var locations=Locations(spec);
        for(int attempt=0;attempt<3;attempt++){
            var uri=new Uri(locations[attempt%locations.Length]);
            ct.ThrowIfCancellationRequested();
            string part=file+".part";
            try{
                progress((attempt>0?"重试 · ":"连接 · ")+uri.Host);
                using var timeout=CancellationTokenSource.CreateLinkedTokenSource(ct);
                timeout.CancelAfter(TimeSpan.FromSeconds(40));
                var token=timeout.Token;
                using var request=new HttpRequestMessage(HttpMethod.Get,uri);
                if(uri.Host=="api.github.com")request.Headers.Accept.ParseAdd("application/vnd.github.raw+json");
                using var response=await Client.SendAsync(request,HttpCompletionOption.ResponseHeadersRead,token);
                response.EnsureSuccessStatusCode();
                await using(var input=await response.Content.ReadAsStreamAsync(token))
                await using(var output=File.Create(part)){
                    byte[] buf=new byte[131072];
                    long total=0, next=0;
                    while(true){
                        timeout.CancelAfter(TimeSpan.FromSeconds(40));
                        var n=await input.ReadAsync(buf,token);
                        if(n==0)break;
                        total+=n;
                        if(total>spec.size+(spec.book?2_000_000:0))throw new IOException("下载文件与版本不符。");
                        await output.WriteAsync(buf.AsMemory(0,n),token);
                        if(total>=next){
                            progress($"{key} · {Math.Min(100,total*100/spec.size)}%");
                            next=total+Math.Max(262144,spec.size/80);
                        }
                    }
                }
                if(!await Valid(part,spec,ct)) throw new IOException("资源校验失败，请核对上游版本。");
                File.Move(part,file,true);return;
            }catch(Exception ex)when(!ct.IsCancellationRequested&&(ex is HttpRequestException or IOException or OperationCanceledException)){
                if(attempt==2)throw new IOException($"无法从 {uri.Host} 下载并校验文件。请检查网络及资源版本后重试。",ex);
                await Task.Delay(900*(attempt+1),ct);
            }finally{File.Delete(part);}
        }
    }

    static async Task Bootstrap(Action<string> progress,CancellationToken ct){
        if(File.Exists(Interpreter))return;
        await Download("python",progress,ct);
        var temp=Path.Combine(Root,"python-"+Guid.NewGuid().ToString("N"));
        try{
            ZipFile.ExtractToDirectory(Path.Combine(Cache,"python"),temp);
            Directory.Move(temp,Runtime);
        }finally{if(Directory.Exists(temp))Directory.Delete(temp,true);}
    }
    public static async Task Install(string key,Action<string> progress,CancellationToken ct){
        if(!Groups.TryGetValue(key,out var group))throw new ArgumentException("未知资源。");
        if(Has(key))return;
        Directory.CreateDirectory(Cache);
        Directory.CreateDirectory(Packs);
        await Bootstrap(progress,ct);
        foreach(var name in group)await Download(name,progress,ct);
        ct.ThrowIfCancellationRequested();
        var stage=Directory.CreateDirectory(Path.Combine(Root,"build-"+Guid.NewGuid().ToString("N"))).FullName;
        try{
            progress("正在校验和整理文件…");
            var psi=new ProcessStartInfo(Interpreter){
                UseShellExecute=false,CreateNoWindow=true,WorkingDirectory=Scripts,
                RedirectStandardError=true,RedirectStandardOutput=true,StandardErrorEncoding=Encoding.UTF8
            };
            foreach(var arg in new[]{"-I","-B","-X","utf8",Path.Combine(Scripts,"install.py"),Cache,stage,key})psi.ArgumentList.Add(arg);
            using var p=Process.Start(psi)??throw new IOException("资源处理程序未启动。");
            var errors=p.StandardError.ReadToEndAsync();
            var messages=p.StandardOutput.ReadToEndAsync();
            using var stop=ct.Register(()=>{try{if(!p.HasExited)p.Kill(true);}catch(InvalidOperationException){}});
            await p.WaitForExitAsync();
            ct.ThrowIfCancellationRequested();
            if(p.ExitCode!=0){
#if DEBUG
                throw new InvalidDataException(await errors);
#else
                throw new InvalidDataException("校验或安装未通过。请检查磁盘空间、系统环境和上游资源版本。");
#endif
            }
            File.WriteAllText(Path.Combine(stage,".ready"),"1");
            Directory.Move(stage,Path.Combine(Packs,key));
            foreach(var name in group)File.Delete(Path.Combine(Cache,name));
        }finally{if(Directory.Exists(stage))Directory.Delete(stage,true);}
    }
}
