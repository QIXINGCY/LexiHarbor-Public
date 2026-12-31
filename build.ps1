$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$out = Join-Path $PSScriptRoot ('dist\build-' + [Guid]::NewGuid().ToString('N'))
dotnet publish App/LexiHarbor.csproj -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -p:EnableCompressionInSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -o $out -v:minimal
if ($LASTEXITCODE -ne 0) { throw 'dotnet publish failed' }
python tools/package.py $out
if ($LASTEXITCODE -ne 0) { throw 'Package verification failed' }
