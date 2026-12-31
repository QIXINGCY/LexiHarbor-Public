using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using System.Text.Json;
using System.Diagnostics;

namespace LexiHarbor;
static class Program
{
    [STAThread]
    static void Main(string[] args)
    {
        ApplicationConfiguration.Initialize();
        bool test=false;
#if DEBUG
        if(args.Length>1&&args[0]=="--resource-test"){
            if(!Guid.TryParse(Environment.GetEnvironmentVariable("LEXIHARBOR_TEST_ID"),out _))return;
            foreach(string key in args.Skip(1)){
                string log=Path.Combine(AppContext.BaseDirectory,"packs-test.log");
                try{
                    Resources.Install(key,msg=>{if(!msg.Contains('%'))File.AppendAllText(log,key+" "+msg+"\n");},CancellationToken.None).GetAwaiter().GetResult();
                    if(key=="speech"){
                        using var audio=new Audio();
                        File.AppendAllText(log,"Recognized: "+audio.Probe()+"\n");
                    }
                    File.AppendAllText(log,key+" OK\n");
                }catch(Exception ex){File.AppendAllText(log,ex.ToString()+"\n");Environment.ExitCode=1;}
            }
            return;
        }
        if(args.Length>1 && args[0]=="--load-epubs"){
            var result=PersonalBooks.Import(args[1..]);
            File.WriteAllText(Path.Combine(AppContext.BaseDirectory,"import-test.json"),JsonSerializer.Serialize(result));
            return;
        }
        test=args.Contains("--test");
#endif
        using var mutex=new Mutex(true,test?"LexiHarbor.Public.test":"LexiHarbor.Public.v1",out var own);
        if(!own){MessageBox.Show("词屿已经打开，请从任务栏切换到应用。","词屿");return;}
        Application.Run(new Window(test));
    }
}
sealed class Window:Form
{
    readonly WebView2 view=new(){Dock=DockStyle.Fill};
    readonly Audio sound=new();
    readonly LanguageWorker translation=new();
    readonly LanguageWorker grammar=new(true);
    readonly bool test;
    TaskCompletionSource? readingSaved;
    bool allowClose;
    CancellationTokenSource? downloading;
    const string site="https://study.lexiharbor.local/";
    public Window(bool testing)
    {
        test=testing;
        Text="词屿  ·  LexiHarbor 公开版";
        Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        BackColor=Color.FromArgb(246,248,252);
        StartPosition=FormStartPosition.CenterScreen;
        MinimumSize=new Size(900,620);
        var area=Screen.PrimaryScreen!.WorkingArea;
        var dpi=(double)DeviceDpi/96;
        Size=new Size(Math.Min(area.Width,(int)(1310*dpi)),Math.Min(area.Height,(int)(880*dpi)));
        if(test){ClientSize=new Size((int)(1280*dpi),(int)(820*dpi));ShowInTaskbar=false;}
        Controls.Add(view);
        Shown+=async (_,_)=>{
            try{await LoadBrowser();}catch(Exception ex){if(test)Log(ex.ToString());else MessageBox.Show("无法启动界面，请检查 Microsoft Edge WebView2 运行时。\n"+ex.Message,Text);Close();}
        };
        FormClosing+=async (_,e)=>{
            if(allowClose||e.CloseReason!=CloseReason.UserClosing||view.CoreWebView2 is not { } browser)return;
            e.Cancel=true;
            if(readingSaved!=null)return;
            readingSaved=new(TaskCreationOptions.RunContinuationsAsynchronously);
            try{
                await browser.ExecuteScriptAsync("Promise.resolve(window.flushReading?.()).finally(()=>window.chrome.webview.postMessage({type:'reading-saved',id:0,text:''}))").WaitAsync(TimeSpan.FromSeconds(1));
                await readingSaved.Task.WaitAsync(TimeSpan.FromSeconds(2));
            }catch(Exception ex)when(ex is InvalidOperationException or TimeoutException or System.Runtime.InteropServices.COMException){
                if(test)Log("Reading checkpoint failed: "+ex.Message);
            }
            allowClose=true;
            if(!IsDisposed)BeginInvoke(Close);
        };
        FormClosed+=(_,_)=>{downloading?.Cancel();grammar.Dispose();translation.Dispose();sound.Dispose();view.Dispose();};
    }
    void Log(string message)=>File.AppendAllText(Path.Combine(AppContext.BaseDirectory,"ui-tests.txt"),message+Environment.NewLine);
    async Task LoadBrowser()
    {
        var profileId=Guid.TryParse(Environment.GetEnvironmentVariable("LEXIHARBOR_TEST_ID"),out var tid)?tid:Guid.NewGuid();
        string local=test?Path.Combine(Path.GetTempPath(),"LexiHarborPublicTest",profileId.ToString("N"),"WebView"):Path.Combine(Resources.Root,"WebView");
        var env=await CoreWebView2Environment.CreateAsync(null,local);
        await view.EnsureCoreWebView2Async(env);
        var web=view.CoreWebView2;
        web.SetVirtualHostNameToFolderMapping("study.lexiharbor.local",Path.Combine(AppContext.BaseDirectory,"ui"),CoreWebView2HostResourceAccessKind.Deny);
        Directory.CreateDirectory(Resources.Packs);
        web.SetVirtualHostNameToFolderMapping("packs.lexiharbor.local",Resources.Packs,CoreWebView2HostResourceAccessKind.Allow);
        web.Settings.AreDefaultContextMenusEnabled=false;
        web.Settings.AreDevToolsEnabled=false;
        web.Settings.IsStatusBarEnabled=false;
        web.Settings.IsZoomControlEnabled=false;
        web.Settings.AreBrowserAcceleratorKeysEnabled=false;
        web.NavigationStarting+=(_,e)=>{e.Cancel=e.Uri!=site+"index.html";};
        web.NewWindowRequested+=(_,e)=>e.Handled=true;
        web.PermissionRequested+=(_,e)=>e.State=CoreWebView2PermissionState.Deny;
        web.WebMessageReceived+=OnMessage;
#if DEBUG
        if(test)web.NavigationCompleted+=async (_,e)=>{
            try{
                Log("Navigation "+e.IsSuccess+" "+e.WebErrorStatus);
                for(int n=0;n<120;n++){
                    await Task.Delay(100);
                    if(await web.ExecuteScriptAsync("!!window.ready")=="true")break;
                }
                foreach(var line in File.ReadAllLines(Path.Combine(AppContext.BaseDirectory,"steps.txt"))){
                    if(line.StartsWith("@")){
                        await Task.Delay(250);
                        using var stream=File.Create(Path.Combine(AppContext.BaseDirectory,line[1..]+".png"));
                        await web.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,stream);
                    }else if(line=="^small") {ClientSize=new Size((int)(900*DeviceDpi/96.0),(int)(660*DeviceDpi/96.0));await Task.Delay(300);}
                    else if(line.StartsWith("!"))await Task.Delay(int.Parse(line[1..]));
                    else Log(System.Text.RegularExpressions.Regex.Unescape(await web.ExecuteScriptAsync(line)));
                }
            }catch(Exception err){Log(err.ToString());}
            Close();
        };
#endif
        web.Navigate(site+"index.html");
    }
    async void OnMessage(object? sender,CoreWebView2WebMessageReceivedEventArgs e)
    {
        if(e.Source!=site+"index.html")return;
        int id=0;
        object? result=null;string? error=null;
        try{
            using var doc=JsonDocument.Parse(e.WebMessageAsJson);
            var j=doc.RootElement;
            id=j.GetProperty("id").GetInt32();
            string text=j.GetProperty("text").GetString()??"";
            switch(j.GetProperty("type").GetString()){
                case "reading-saved":readingSaved?.TrySetResult();return;
                case "resources":result=Resources.Status();break;
                case "cancel-resource":downloading?.Cancel();break;
                case "install":
                    if(downloading!=null)throw new InvalidOperationException("另一个资源正在安装。");
                    downloading=new();
                    try{
                        var progress=new Progress<string>(msg=>{
                            if(!IsDisposed&&!view.IsDisposed)view.CoreWebView2?.PostWebMessageAsJson(JsonSerializer.Serialize(new{type="resource-progress",key=text,msg}));
                        });
                        await Task.Run(()=>Resources.Install(text,((IProgress<string>)progress).Report,downloading.Token));
                        result=Resources.Status();
                    }catch(OperationCanceledException){throw new Exception("已取消下载。");}
                    finally{downloading.Dispose();downloading=null;}
                    break;
                case "word-file":
                    using(var file=new OpenFileDialog{Filter="词表|*.txt;*.tsv;*.json"}){
                        if(file.ShowDialog(this)==DialogResult.OK){
                            if(new FileInfo(file.FileName).Length>16_000_000)throw new Exception("单个词表请控制在 16 MB 以内。");
                            result=await File.ReadAllTextAsync(file.FileName);
                        }
                    }
                    break;
                case "speak": sound.Speak(text,j.GetProperty("rate").GetInt32());break;
                case "stop":sound.Silence();break;
                case "record":
                    if(!Resources.Has("speech"))throw new Exception("请先在「资源中心」下载口语识别模型。");
                    sound.Start();break;
                case "finish":result=await sound.End(false);break;
                case "cancel":await sound.End(true);break;
                case "replay":sound.Replay();break;
                case "news":result=await News.Read(text);break;
                case "translate":
                    if(!Resources.Has("translation"))throw new Exception("请先在「资源中心」下载离线翻译。");
                    result=await translation.Request(text);break;
                case "grammar":
                    if(!Resources.Has("grammar"))throw new Exception("请先在「资源中心」下载语法分析。");
                    result=await grammar.Request(text);break;
                case "local-books":result=await Task.Run(PersonalBooks.List);break;
                case "local-content":result=await Task.Run(()=>PersonalBooks.Data(text));break;
                case "local-import":
                    using(var book=new OpenFileDialog{Filter="英文电子书|*.epub",Multiselect=true,Title="导入未加密的英文 EPUB"}){
                        if(book.ShowDialog(this)==DialogResult.OK)result=await Task.Run(()=>PersonalBooks.Import(book.FileNames));
                    }break;
                case "local-forget":
                    if(MessageBox.Show(this,"从词屿移除这本书的本地副本？原始 EPUB 文件不会被修改。","移出书架",MessageBoxButtons.YesNo,MessageBoxIcon.Question)==DialogResult.Yes){
                        PersonalBooks.Forget(text);result=true;
                    }break;
                case "open":
                    if(text is "https://standardebooks.org/ebooks" or "https://github.com/RealKai42/qwerty-learner" or "https://ufal.mff.cuni.cz/udpipe/1/models" or "https://github.com/skywind3000/ECDICT" or "https://alphacephei.com/vosk/models" or "https://github.com/argosopentech/argos-translate" || News.Allowed(text)||System.Text.RegularExpressions.Regex.IsMatch(text,@"\Ahttps://(?:github\.com/standardebooks/[a-z0-9_-]+|zjlib\.overdrivechina\.cn/media/[0-9]+|ebible\.org/details\.php\?id=(?:engwebp|cmn-cu89s))\z"))
                        Process.Start(new ProcessStartInfo(text){UseShellExecute=true});
                    break;
                case "export":
                    using(var file=new SaveFileDialog{Filter="词屿备份|*.json",FileName="LexiHarbor-"+DateTime.Now.ToString("yyyyMMdd-HHmm")+".json"}){
                        if(file.ShowDialog(this)==DialogResult.OK){await File.WriteAllTextAsync(file.FileName,text);result=true;}
                    }break;
                case "import":
                    using(var file=new OpenFileDialog{Filter="词屿备份|*.json"}){
                        if(file.ShowDialog(this)==DialogResult.OK && new FileInfo(file.FileName).Length<=50_000_000)result=await File.ReadAllTextAsync(file.FileName);
                    }break;
            }
        } catch(Exception ex){ error=ex.Message; }
        if(!IsDisposed && !view.IsDisposed)view.CoreWebView2?.PostWebMessageAsJson(JsonSerializer.Serialize(new{id,result,error}));
    }
}
