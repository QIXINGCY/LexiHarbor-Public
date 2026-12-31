using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Xml;
using System.Xml.Linq;
using HtmlAgilityPack;

namespace LexiHarbor;

// No files are extracted. Only plain text from local EPUB spine documents is
// persisted, never active HTML, external links, scripts or remote resources.
static class PersonalBooks
{
    static readonly string Folder=Path.Combine(Resources.Root,"Books");
    static readonly Regex Id=new(@"\Alocal-[0-9a-f]{64}\z");
    static string FileFor(string id) => Id.IsMatch(id)?Path.Combine(Folder,id+".json"):throw new InvalidDataException("书籍编号无效。");
    public static object List()
    {
        var books=new List<JsonElement>();
        if(Directory.Exists(Folder))
            foreach(var p in Directory.EnumerateFiles(Folder,"local-*.json")){
                try{
                    var header=JsonSerializer.Deserialize<JsonElement>(File.ReadLines(p).First());
                    if(header.GetProperty("id").GetString()==Path.GetFileNameWithoutExtension(p))books.Add(header);
                }catch(Exception){/* A damaged entry should not prevent opening the shelf. */}
            }
        return books;
    }
    public static object Data(string id)
    {
        try{return JsonSerializer.Deserialize<string[][]>(File.ReadLines(FileFor(id)).Skip(1).First())!;}
        catch(Exception){throw new InvalidDataException("未能读取本机电子书，请重新导入。");}
    }
    public static void Forget(string id)=>File.Delete(FileFor(id));

    public static object Import(string[] paths){
        var errors=new List<string>();
        var ids=new List<string>();
        foreach(var path in paths){
            try{ids.AddRange(Add(path));}
            catch(InvalidDataException ex){errors.Add(Path.GetFileName(path)+" · "+ex.Message);}
            catch(Exception){errors.Add(Path.GetFileName(path)+" · 无法解析，请选择未加密的英文 EPUB。");}
        }
        return new {ids,errors,books=List()};
    }
    static string Clean(string s)=>Regex.Replace(HtmlEntity.DeEntitize(s).Replace("\u200b","").Replace("\u00ad",""),@"\s+"," ").Trim();
    static string[] Add(string path){
        if(!string.Equals(Path.GetExtension(path),".epub",StringComparison.OrdinalIgnoreCase))throw new InvalidDataException("只支持 EPUB。");
        using var stream=File.OpenRead(path);
        if(stream.Length>80_000_000)throw new InvalidDataException("文件超过 80 MB。");
        var id="local-"+Convert.ToHexStringLower(SHA256.HashData(stream));
        stream.Position=0;
        using var zip=new ZipArchive(stream,ZipArchiveMode.Read);
        if(zip.Entries.Count>15000)throw new InvalidDataException("文件过多。");
        long remaining=32_000_000;
        string Read(string name){
            var entry=zip.GetEntry(name)??throw new InvalidDataException("电子书缺少必要文件。");
            if(entry.Length>6_000_000||(remaining-=entry.Length)<0)throw new InvalidDataException("电子书文本过大。");
            using var input=entry.Open();
            var buf=new byte[(int)entry.Length];
            input.ReadExactly(buf);
            return Encoding.UTF8.GetString(buf).TrimStart('\uFEFF');
        }
        XDocument Xml(string name){
            using var reader=XmlReader.Create(new StringReader(Read(name)),new XmlReaderSettings {DtdProcessing=DtdProcessing.Ignore,XmlResolver=null});
            return XDocument.Load(reader);
        }
        var root=Xml("META-INF/container.xml").Descendants().First(x=>x.Name.LocalName=="rootfile").Attribute("full-path")!.Value;
        var opf=Xml(root);
        string Meta(string key)=>Clean(opf.Descendants().FirstOrDefault(x=>x.Name.LocalName==key)?.Value??"");
        var title=Meta("title");
        if(title.Length==0)title=Path.GetFileNameWithoutExtension(path);
        var author=Meta("creator");
        bool sample=Regex.IsMatch(title,@"^(?:sample|preview)\s*:",RegexOptions.IgnoreCase)||Path.GetFileName(path).Contains("试读");
        title=Regex.Replace(title,@"^(?:sample|preview)\s*:\s*","",RegexOptions.IgnoreCase);
        var files=opf.Descendants().Where(x=>x.Name.LocalName=="item")
            .ToDictionary(x=>x.Attribute("id")!.Value,x=>x.Attribute("href")!.Value);
        var opfUri=new Uri("https://epub.local/"+root);
        var encrypted=new HashSet<string>();
        if(zip.GetEntry("META-INF/encryption.xml")!=null)
            foreach(var el in Xml("META-INF/encryption.xml").Descendants().Where(x=>x.Name.LocalName=="CipherReference"))
                encrypted.Add(Uri.UnescapeDataString((string?)el.Attribute("URI")??"").TrimStart('/'));
        var labels=new List<string>();
        var body=new List<string[]>();
        int total=0;
        foreach(var item in opf.Descendants().Where(x=>x.Name.LocalName=="itemref")){
            if((string?)item.Attribute("linear")=="no")continue;
            var href=files[item.Attribute("idref")!.Value];
            if(!Uri.TryCreate(opfUri,href,out var uri)||uri.Host!="epub.local")continue;
            var name=Uri.UnescapeDataString(uri.AbsolutePath.TrimStart('/'));
            if(encrypted.Contains(name))throw new InvalidDataException("正文已加密，无法导入。");
            if(Regex.IsMatch(Path.GetFileName(name),@"^(cover|titlepage|nav|toc|contents|copyright|imprint|colophon|uncopyright|TempOverDriveBackMatter)\.",RegexOptions.IgnoreCase))continue;
            var doc=new HtmlAgilityPack.HtmlDocument();
            doc.OptionMaxNestedChildNodes=160;
            doc.LoadHtml(Read(name));
            var node=doc.DocumentNode.SelectSingleNode("//body");
            if(node==null)continue;
            foreach(var t in node.Descendants().Where(x=>x.Name is "script" or "style" or "nav" or "svg" or "noscript").ToArray())t.Remove();
            var label=Clean(node.SelectSingleNode(".//h1|.//h2")?.InnerText??doc.DocumentNode.SelectSingleNode("//title")?.InnerText??"");
            if(label.Length==0||label==title)label="Chapter "+(labels.Count+1);
            var paras=node.Descendants("p").Select(x=>Clean(x.InnerText)).Where(x=>x.Length>0).ToArray();
            if(paras.Length==0)continue;
            int words=paras.Sum(p=>Regex.Count(p,@"[a-zA-Z]+(?:['’-][a-zA-Z]+)*"));
            if(words==0)continue;
            if(labels.Count>=1600||paras.Any(p=>p.Length>35000)||(total+=words)>1_500_000)
                throw new InvalidDataException("文本过长，请拆分后导入。");
            labels.Add(label);
            body.Add(paras);
        }
        if(total<10)throw new InvalidDataException("没有可读取的英文段落，请检查是否为扫描版或加密版。");
        Directory.CreateDirectory(Folder);
        Store(id,title,author,sample,labels,body);
        return [id];
    }
    static void Store(string id,string title,string author,bool sample,List<string> labels,List<string[]> body){
        var chapters=body.Select((rows,i)=>new {
            title=labels[i],paragraphs=rows.Length,words=rows.Sum(p=>Regex.Count(p,@"[a-zA-Z]+(?:['’-][a-zA-Z]+)*"))
        }).ToArray();
        int total=chapters.Sum(c=>c.words);
        var dest=FileFor(id);
        string temp=dest+Guid.NewGuid().ToString("N")+".tmp";
        try{
            File.WriteAllLines(temp,[JsonSerializer.Serialize(new {id,title,author,sample,local=true,words=total,chapters}),JsonSerializer.Serialize(body)]);
            File.Move(temp,dest,true);
        }finally{File.Delete(temp);}
    }
}
