# 词屿 · LexiHarbor

Windows 英语学习桌面应用。用单词卡和间隔复习练词汇，在文章和书籍中点词、收藏原句、查看翻译和语法。

**[下载 Windows x64 版 ZIP](https://github.com/QIXINGCY/LexiHarbor-Public/releases/latest/download/LexiHarbor-Public-Windows-x64.zip)**　·　[发布记录与 SHA-256](https://github.com/QIXINGCY/LexiHarbor-Public/releases/latest)

## 第一次使用

1. 在 64 位 Windows 10 或 11 上把 ZIP **全部解压**，打开 `LexiHarbor` 文件夹，双击 `LexiHarbor.exe`。保留旁边的 `ui` 和 `scripts` 文件夹。无需安装 .NET SDK 或 Python。
2. 可以直接试用 24 张原创双语词卡和 3 篇原创文章。在左侧打开 **资源中心**，查看各项来源、大小与使用条件，选择需要的资源并确认下载。第一次会另从 [Python 官网](https://www.python.org/downloads/windows/) 获取约 11 MB 的独立运行组件。
3. 在「词汇库」切换词书，在「专项练习」练习释义、拼写、听写、句子翻译和跟读。在「名著阅读」打开已下载的书，阅读位置会保存到章节和段落。

需要 [Microsoft Edge WebView2 运行时](https://developer.microsoft.com/microsoft-edge/webview2/)。朗读需要 Windows 英文语音，录音需要麦克风权限。程序未做代码签名，请从本仓库的 Releases 下载并核对校验值。

## 按需获取学习资料

发布包仅带程序、必要的运行库和原创示例。点击确认后，应用从下列来源取回文件，核对版本与校验值，在本机整理。请按来源方条款及所在地适用的要求使用。

| 资源 | 来源与用途 |
| --- | --- |
| 备考词表 | [Qwerty Learner](https://github.com/RealKai42/qwerty-learner) 的六级、雅思和托福学习词表。含释义和部分音标，不含例句，供备考参考。 |
| 阅读词典 | [ECDICT](https://github.com/skywind3000/ECDICT)，扩展阅读查词与词形识别。 |
| 英译中 | [Argos Translate](https://github.com/argosopentech/argos-translate) 的英中模型、[CTranslate2](https://pypi.org/project/ctranslate2/) 和 [SentencePiece](https://pypi.org/project/sentencepiece/)。支持逐句、全文或当前章节翻译。机译可能有误。 |
| 语法分析 | [ÚFAL UDPipe](https://ufal.mff.cuni.cz/udpipe/1/models) 和 [English EWT 模型](https://github.com/jwijffels/udpipe.models.ud.2.5)。该模型仅限非商业使用，请查看 CC BY-NC-SA 4.0 条款。 |
| 口语跟读 | [Vosk 英语小模型](https://alphacephei.com/vosk/models)。按识别出的词序估算匹配度。 |
| 英文名著 | [Standard Ebooks](https://standardebooks.org/ebooks) 的 [32 本作品目录](App/scripts/classics.json)，逐本选择下载。不同地区的版权期限可能不同。 |
| 《圣经》 | eBible.org 的 [World English Bible](https://ebible.org/details.php?id=engwebp) 与 [中文和合本](https://ebible.org/details.php?id=cmn-cu89s)。 |

各资源的实际下载地址与校验值见 [sources.json](App/scripts/sources.json)。当上游文件内容变化时，安装会中止。若网络中断，重新点击下载即可。名著按指定提交和实际使用的文件校验。应用不托管第三方词库、书籍正文或模型。

## 使用自己的文件

- **导入词表**　进入资源中心，选择要添加到的词书。使用 UTF-8 的 TSV、TXT 或 JSON，单个文件最多 16 MB、6 万行。文本每行按英文、中文释义、英文例句、中文译文、音标排列，列间用 Tab 分隔，后三项可以省略。JSON 可使用下方格式。
- **导入书籍**　仅导入自己有权使用的未加密英文 EPUB。受保护的作品请自行购买或按图书馆要求借阅。书架的「哈利·波特」分类提供图书馆借阅入口，借阅资格与可用性由图书馆决定。程序不提供该系列正文或解密工具。

```json
[
  {"w":"harbor","z":"港湾","e":"A fishing boat entered the harbor at dawn.","c":"清晨，一艘渔船驶进了港湾。","p":"ˈhɑːrbər"}
]
```

同一拼写的词条合并，导入的释义优先。句子翻译只选有双语例句的词条，口语跟读只选有英文例句的词条。

## 数据与迁移

学习数据保存在 `%LOCALAPPDATA%\LexiHarborPublic`。点「学习设置 → 导出备份」可以保存练习记录、生词本、阅读位置、粘贴的文章和设置。备份可能包含个人原句，请自行妥善保存。在另一台电脑上先下载相应资源、导入相同的词表和 EPUB，再选择「合并备份」。下载资源及整本书不在备份内。

词典、机译、分析和跟读识别在资源安装后本机运行。资源下载会访问相应提供方，手动更新文章会访问 MIT News 和 NASA。应用不会把学习记录、导入文件或录音上传到该 GitHub 仓库。

## 从源码构建

开发环境为 Windows x64、.NET 10 SDK 和 Python 3.11 或更高版本。构建使用 NuGet 还原依赖。桌面界面在 WebView2 中运行，直接用浏览器打开 HTML 无法调用桌面功能。

```powershell
dotnet run --project App
.\build.ps1
```

打包脚本检查文件清单，输出 `dist/LexiHarbor-Public-Windows-x64.zip` 和对应的 SHA-256 文件。随包第三方组件的声明见 [licenses](licenses)。可选学习资源遵循各自的许可与使用条件。
