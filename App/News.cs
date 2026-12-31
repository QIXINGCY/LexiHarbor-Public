using System.Xml;
using System.Xml.Linq;
using System.Net;
using System.Text.RegularExpressions;
using HtmlAgilityPack;
namespace LexiHarbor;

static class News
{
    static readonly HttpClient client=new(new HttpClientHandler{AutomaticDecompression=DecompressionMethods.All,AllowAutoRedirect=false}){
        Timeout=TimeSpan.FromSeconds(20),MaxResponseContentBufferSize=5000000
    };
    public static bool Allowed(string url)=>Uri.TryCreate(url,UriKind.Absolute,out var u) && u.Scheme=="https" && u.IsDefaultPort && u.UserInfo=="" && u.Host is "www.nasa.gov" or "science.nasa.gov" or "news.mit.edu";
    static string Plain(string s)=> Regex.Replace(WebUtility.HtmlDecode(s),@"\s+"," ").Trim();
    public static async Task<List<object>> Read(string source)
    {
        var url=source switch {
            "NASA"=>"https://www.nasa.gov/feed/",
            "MIT News"=>"https://news.mit.edu/rss/research",
            _=>throw new Exception("未知来源")
        };
        using var req=new HttpRequestMessage(HttpMethod.Get,url);
        req.Headers.UserAgent.ParseAdd("LexiHarbor/1.0 (Windows; RSS reader)");
        using var response=await client.SendAsync(req).ConfigureAwait(false);
        response.EnsureSuccessStatusCode();
        using var x=XmlReader.Create(await response.Content.ReadAsStreamAsync(),new XmlReaderSettings{DtdProcessing=DtdProcessing.Prohibit,XmlResolver=null,MaxCharactersInDocument=5000000});
        var doc=XDocument.Load(x);
        var result=new List<object>();
        foreach(var item in doc.Descendants("item").Take(25)){
            string field(string key)=>item.Elements().FirstOrDefault(el=>el.Name.LocalName==key)?.Value??"";
            string link=field("link").Trim(),title=Plain(field("title"));
            if(!Allowed(link)||title.Length<4)continue;
            var html=new HtmlAgilityPack.HtmlDocument();
            html.LoadHtml(field("encoded"));
            foreach(var el in html.DocumentNode.SelectNodes("//script|//style|//noscript|//iframe|//figure|//aside|//nav|//form|//footer|//svg|//button")?.ToList()??[])el.Remove();
            var paras=(html.DocumentNode.SelectNodes("//p")?.Select(n=>Plain(n.InnerText))??[])
                .Where(x=>x.Length>42 && x.Length<2200 && !Regex.IsMatch(x,@"(https?://|@|^Related |^Read more|^Learn more|^Image Credit|^Media contact|^For more information|^Download|^For questions)", RegexOptions.IgnoreCase))
                .Distinct().Take(60).ToList();
            if(paras.Sum(p=>p.Length)<600)continue;
            var date=DateTimeOffset.TryParse(field("pubDate"),out var dt)?dt.ToString("yyyy-MM-dd"):"";
            result.Add(new{id=link,link,title,source,author=Plain(field("creator")),date,paras});
            if(result.Count>=8)break;
        }
        if(result.Count==0)throw new Exception("订阅源暂时未提供完整文章。");
        return result;
    }
}
