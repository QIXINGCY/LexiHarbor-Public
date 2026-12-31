using System.Speech.Synthesis;
using System.Speech.AudioFormat;
using System.Text.Json;
using NAudio.Wave;
using Vosk;

namespace LexiHarbor;
sealed class Audio : IDisposable
{
    readonly Lazy<Model> model = new(() =>
    {
        Vosk.Vosk.SetLogLevel(-1);
        return new Model(Path.Combine(Resources.Packs, "speech", "vosk-model-small-en-us-0.15"));
    });
    SpeechSynthesizer? voice;
    WaveInEvent? mic;
    WaveOutEvent? player;
    RawSourceWaveStream? replay;
    byte[]? recent;
    readonly WaveFormat format = new(16000,16,1);
    readonly MemoryStream buffer = new();
    TaskCompletionSource? finished;
    public bool Recording => mic != null;
    public void Speak(string text, int speed)
    {
        if (Recording) throw new Exception("录音时无法播放示范，请先结束录音。");
        Silence();
        voice ??= new SpeechSynthesizer();
        var en = voice.GetInstalledVoices().FirstOrDefault(v=>v.Enabled && v.VoiceInfo.Culture.Name=="en-US")
            ?? voice.GetInstalledVoices().FirstOrDefault(v=>v.Enabled && v.VoiceInfo.Culture.TwoLetterISOLanguageName=="en");
        if (en==null) throw new Exception("请在 Windows 语言设置中添加英语语音包。");
        voice.SelectVoice(en.VoiceInfo.Name);
        voice.Rate = Math.Clamp(speed,-5,3);
        voice.SpeakAsync(text[..Math.Min(text.Length,4000)]);
    }
    public void Silence()
    {
        voice?.SpeakAsyncCancelAll();
        player?.Stop(); player?.Dispose(); player=null;
        replay?.Dispose(); replay=null;
    }
    public void Start()
    {
        if (Recording) throw new Exception("正在录音。");
        Silence();
        try {
            var input = mic = new WaveInEvent{ WaveFormat=format,BufferMilliseconds=60 };
            lock(buffer) buffer.SetLength(0);
            var signal = finished = new(TaskCreationOptions.RunContinuationsAsynchronously);
            input.DataAvailable += (_,e)=>{lock(buffer) if(buffer.Length<32_000*35)buffer.Write(e.Buffer,0,e.BytesRecorded);};
            input.RecordingStopped += (_,e)=>{ if(e.Exception!=null)signal.TrySetException(e.Exception);else signal.TrySetResult(); };
            input.StartRecording();
            _=Task.Delay(32000).ContinueWith(_=>{try{ if(mic==input)input.StopRecording(); }catch{}});
        } catch { mic?.Dispose();mic=null;throw new Exception("未能打开麦克风，请检查输入设备和 Windows 麦克风权限。"); }
    }
    public async Task<string> End(bool discard)
    {
        var input = mic;
        if(input==null || finished==null)return "";
        var task=finished.Task;
        try {
            input.StopRecording();
            await task.WaitAsync(TimeSpan.FromSeconds(3));
        } finally {input.Dispose(); mic=null;}
        if(discard)return "";
        byte[] bytes;
        lock(buffer) bytes=buffer.ToArray();
        if(bytes.Length<9000) throw new Exception("录音太短，请再读一次。");
        recent=bytes;
        return await Task.Run(()=>Recognize(bytes));
    }
    public void Replay()
    {
        if(recent==null||Recording)return;
        Silence();
        player = new WaveOutEvent();
        replay = new RawSourceWaveStream(new MemoryStream(recent),format);
        player.Init(replay);player.Play();
    }
    string Recognize(byte[] bytes)
    {
        lock(model) {
            using var rec = new VoskRecognizer(model.Value,16000f);
            var pieces=new List<string>();
            void Read(string json){
                using var doc=JsonDocument.Parse(json);
                if(doc.RootElement.TryGetProperty("text",out var t) && t.GetString() is string s && s!="")pieces.Add(s);
            }
            for(int i=0;i<bytes.Length;i+=4000) {
                var data=bytes[i..Math.Min(bytes.Length,i+4000)];
                if(rec.AcceptWaveform(data,data.Length))Read(rec.Result());
            }
            Read(rec.FinalResult());
            return string.Join(" ",pieces);
        }
    }
#if DEBUG
    public string Probe()
    {
        using var speaker = new SpeechSynthesizer();
        speaker.SelectVoice(speaker.GetInstalledVoices().First(v=>v.VoiceInfo.Culture.Name.StartsWith("en")).VoiceInfo.Name);
        using var output=new MemoryStream();
        speaker.SetOutputToAudioStream(output,new SpeechAudioFormatInfo(16000,AudioBitsPerSample.Sixteen,AudioChannel.Mono));
        speaker.Speak("We need to protect the environment and the natural world.");
        return Recognize(output.ToArray());
    }
#endif
    public void Dispose()
    {
        Silence(); voice?.Dispose(); mic?.Dispose(); buffer.Dispose();
        if(model.IsValueCreated)lock(model)model.Value.Dispose();
    }
}
