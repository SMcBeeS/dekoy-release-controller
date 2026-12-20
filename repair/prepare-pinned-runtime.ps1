param([Parameter(Mandatory)][string]$Source,[Parameter(Mandatory)][string]$Output)
$ErrorActionPreference='Stop'
if ($PSVersionTable.PSVersion.Major -lt 7) { throw 'PowerShell 7 is required' }
$src=(Resolve-Path -LiteralPath $Source).Path
$requiredMain=Join-Path $src 'native\DekoyPlayer\main.cpp'
if(!(Test-Path -LiteralPath $requiredMain -PathType Leaf)){throw 'Native player entry point missing'}
$nativeMain=[IO.File]::ReadAllText($requiredMain)
if(!$nativeMain.Contains('L"--bridge-embedded"') -or !$nativeMain.Contains('L"--bridge-source-embedded"')){
 throw 'Native player must include the reviewed embedded bootstrap before building this private host'
}
if(Test-Path -LiteralPath $Output){throw 'Use a fresh private runtime input directory'}
New-Item -ItemType Directory -Path $Output | Out-Null
$out=(Resolve-Path -LiteralPath $Output).Path
function PinnedArchive([string]$name,[string]$url,[string]$sha){
 $zip=Join-Path $out "$name.zip"
 & curl.exe -fsSL --proto '=https' --proto-redir '=https' --connect-timeout 15 --max-time 180 --retry 2 -o $zip $url
 if($LASTEXITCODE -ne 0){throw "Could not fetch pinned $name archive"}
 if((Get-FileHash -LiteralPath $zip).Hash.ToLowerInvariant() -cne $sha){throw "Pinned $name archive digest mismatch"}
 $dest=Join-Path $out $name
 New-Item -ItemType Directory -Path $dest|Out-Null
 & tar.exe -xf $zip -C $dest
 if($LASTEXITCODE -ne 0){throw "Could not extract pinned $name archive"}
 return $dest
}
$node=PinnedArchive 'node' 'https://nodejs.org/dist/v24.22.0/node-v24.22.0-win-x64.zip' 'f9683a19877e12a9b167305c8db71040d812876359de21f0d2e97c3f321f80c3'
$llvm=PinnedArchive 'llvm' 'https://github.com/mstorsjo/llvm-mingw/releases/download/20261215/llvm-mingw-20261215-ucrt-x86_64.zip' '3a8a99a53ba23f48e8f9c41214e3170a97aeb1b0b7d9dd2eb4e2c514669a2797'
$mpv=PinnedArchive 'mpv' 'https://github.com/mpv-player/mpv/releases/download/v0.42.0/libmpv-v0.42.0-x86_64-w64-mingw32-lgpl.zip' '8e5f77430efc53ef175804ba6618527e3af0448a0dcabf04d3cc72659d1a6fce'
$bin=Join-Path $out 'bin'
New-Item -ItemType Directory -Path $bin|Out-Null
$player=Join-Path $bin 'DekoyPlayer.exe'
$cpp=Join-Path $src 'native\DekoyPlayer\main.cpp'
$compiler=Join-Path $llvm 'llvm-mingw-20261215-ucrt-x86_64\bin\clang++.exe'
if(!(Test-Path -LiteralPath $cpp -PathType Leaf)){throw 'Pinned source is missing the native player entry point'}
& $compiler -std=c++20 -O2 -Wall -Wextra -Werror -DUNICODE -D_UNICODE -municode -mwindows -static "-I$mpv/include" $cpp "$mpv/libmpv.dll.a" -ld2d1 -ldwrite -ld3d11 -ldxgi -lcomdlg32 -lgdi32 -lshell32 -o $player
if($LASTEXITCODE -ne 0){throw 'Native player compilation failed'}
$payload = @{
 'libmpv-2.dll'= @("$mpv\libmpv-2.dll",'94FB87247732C59915CD59808BC582E843A71C22214B7B6C1E5563AA8149CEF4')
 'LICENSE.LGPL'= @("$mpv\LICENSE.LGPL",'72B672113D642CBB8EF5DCC76938DB801983C56E50B1400AB930F1A64D6DC8D9')
 'node.exe'= @("$node\node-v24.22.0-win-x64\node.exe",'BA93F9A70BD86FCE3EBBB39EC758501458453467AA92A34A0A3602D1E3FC2B9C')
 'NODE-LICENSE.txt'= @("$node\node-v24.22.0-win-x64\LICENSE",'ED34DD8E3F0A78DBAF00D0444CE8E285B015B765379C2E17880455F70370F8E9')
}
foreach($n in $payload.Keys){
 $record=$payload[$n]
 if((Get-FileHash -LiteralPath $record[0]).Hash -cne $record[1]){throw "Pinned $n payload digest mismatch"}
 Copy-Item -LiteralPath $record[0] -Destination (Join-Path $bin $n)
}
Write-Output "Pinned runtime and native compiler inputs verified: $bin"
