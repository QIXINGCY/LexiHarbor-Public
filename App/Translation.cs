using System.Diagnostics;
using System.Text;
using System.Text.Json;

namespace LexiHarbor;

// Created lazily, one process for each offline language service. Only the local
// WebView host can send requests. Article text never goes on a command line.
sealed class LanguageWorker(bool grammar=false) : IDisposable
{
    readonly string Folder = Path.Combine(Resources.Packs, grammar ? "grammar" : "translation");
    readonly SemaphoreSlim gate = new(1, 1);
    readonly System.Windows.Forms.Timer idle = new(){Interval=180000};
    readonly string name=grammar?"语法分析":"翻译";
    Process? worker;
    bool closed;

    void OnIdle(object? sender,EventArgs e)=>Stop();

    Process EnsureWorker()
    {
        if (worker is { HasExited:false }) return worker;
        Stop();
        idle.Tick-=OnIdle;
        idle.Tick+=OnIdle;
        var start = new ProcessStartInfo(Resources.Interpreter)
        {
            WorkingDirectory = Folder,
            UseShellExecute = false,
            CreateNoWindow = true,
            WindowStyle = ProcessWindowStyle.Hidden,
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            StandardInputEncoding = new UTF8Encoding(false),
            StandardOutputEncoding = Encoding.UTF8
        };
        foreach (string arg in new[]{"-I","-B","-X","utf8",Path.Combine(Resources.Scripts, grammar?"grammar.py":"translate.py")}) start.ArgumentList.Add(arg);
        worker = Process.Start(start) ?? throw new IOException();
        worker.BeginErrorReadLine();
        return worker;
    }

    public async Task<object> Request(string text)
    {
        if(string.IsNullOrWhiteSpace(text) || text.Length>(grammar?3000:36000))
            throw new ArgumentException("句子为空或过长，请分段后再试。");
        await gate.WaitAsync();
        try
        {
            if(closed)throw new OperationCanceledException();
            idle.Stop();
            var p = EnsureWorker();
            await p.StandardInput.WriteLineAsync(JsonSerializer.Serialize(text));
            await p.StandardInput.FlushAsync();
            var line = await p.StandardOutput.ReadLineAsync().WaitAsync(TimeSpan.FromSeconds(45));
            if(line is null)throw new IOException();
            using var json = JsonDocument.Parse(line);
            if(grammar)
            {
                if(json.RootElement.TryGetProperty("analysis",out var analysis))return analysis.Clone();
                if(json.RootElement.TryGetProperty("error",out var err))throw new InvalidDataException(err.GetString());
                throw new InvalidDataException("这句话未能分析，请尝试缩短句子。");
            }
            if(!json.RootElement.TryGetProperty("zh",out var value) || value.GetString() is not string zh || string.IsNullOrWhiteSpace(zh))
                throw new InvalidDataException("未能翻译这句话，请重试或缩短句子。");
            return zh;
        }
        catch(InvalidDataException){throw;}
        catch(TimeoutException){Stop();throw new Exception($"本句{name}超时，请重试或拆分长句。");}
        catch(Exception) when(!closed)
        {
            Stop();
            throw new Exception($"离线{name}未能启动，请检查程序目录中的 data\\translation 文件夹是否完整。");
        }
        finally
        {
            if(!closed && worker!=null)idle.Start();
            gate.Release();
        }
    }

    void Stop()
    {
        idle.Stop();
        var p=worker;
        worker=null;
        if(p==null)return;
        try{if(!p.HasExited)p.Kill();}
        catch(InvalidOperationException){}
        catch(System.ComponentModel.Win32Exception){}
        finally{p.Dispose();}
    }

    public void Dispose()
    {
        closed=true;
        Stop();
        idle.Dispose();
    }
}
