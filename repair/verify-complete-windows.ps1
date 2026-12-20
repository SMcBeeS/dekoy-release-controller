param(
 [Parameter(Mandatory)][string]$Checkout,
 [Parameter(Mandatory)][version]$LastPublished,
 [switch]$VerifyOnly
)
$ErrorActionPreference='Stop'
if($PSVersionTable.PSVersion.Major -lt 7){throw 'PowerShell 7 required'}
$root=(Resolve-Path -LiteralPath $Checkout).Path
$win=Join-Path $root 'desktop\windows'
$review=Join-Path $PSScriptRoot 'verified-runtime-distribution.json'
if(!$VerifyOnly -and !(Test-Path -LiteralPath $review -PathType Leaf)){
 throw 'Production hold: corresponding runtime source and redistribution notices are not yet verified'
}
if(!$VerifyOnly){
 $approved=Get-Content -LiteralPath $review -Raw|ConvertFrom-Json
 if($approved.dllSHA256 -cne '94FB87247732C59915CD59808BC582E843A71C22214B7B6C1E5563AA8149CEF4' -or
    !$approved.correspondingSource -or !$approved.verifiedRuntimeNotice){
  throw 'Production hold: fixed binary provenance does not match the checked redistribution materials'
 }
}
Push-Location -LiteralPath $win
try {
 $v=(Get-Content -LiteralPath 'release.json' -Raw|ConvertFrom-Json).version
 if($v -cnotmatch '^(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})$' -or [version]$v -le $LastPublished){throw 'Invalid release version'}
 # A local verify-only run may point at an already built scratch copy. Production always rebuilds.
 if(!$VerifyOnly -or !(Test-Path -LiteralPath 'dist/BOOTSTRAP-build.txt')){
  if(Test-Path -LiteralPath 'dist'){throw 'Fresh Windows build checkout required'}
  & pwsh -NoProfile -File ./build.ps1 -Package -Bootstrap
  if($LASTEXITCODE){throw 'Installer compile/package/update core tests failed'}
 }
 $dist=(Resolve-Path -LiteralPath 'dist').Path
 $built=(Resolve-Path -LiteralPath (Get-Content -LiteralPath 'dist/BOOTSTRAP-build.txt' -Raw).Trim()).Path
 if((Split-Path -Parent $built) -cne $dist -or (Split-Path -Leaf $built) -cnotmatch '^build-[0-9a-f]{32}$'){throw 'Unexpected Windows build output'}
 $name="Dekoy-$v-x64-Setup.exe"
 $manifest=Import-Csv -LiteralPath (Join-Path $built 'payload.csv')
 $runtimeRoot=Join-Path $built 'extract\$_1_\player-runtime'
 foreach($p in @('node.exe','NODE-LICENSE.txt','player-pipe.cjs','player-process.cjs','media-sources.cjs','native\DekoyPlayer\build\bin\DekoyPlayer.exe','native\DekoyPlayer\build\bin\libmpv-2.dll','native\DekoyPlayer\build\bin\LICENSE.LGPL')){
  $row=@($manifest|Where-Object Path -CEQ "player-runtime\$p")
  if($row.Count -ne 1 -or (Get-FileHash -LiteralPath (Join-Path $runtimeRoot $p)).Hash -ine $row[0].SHA256){throw "Runtime payload inventory mismatch: $p"}
 }
 if((Get-FileHash -LiteralPath (Join-Path $runtimeRoot 'node.exe')).Hash -cne 'BA93F9A70BD86FCE3EBBB39EC758501458453467AA92A34A0A3602D1E3FC2B9C'){throw 'Unexpected installer runtime'}
 if((Get-FileHash -LiteralPath (Join-Path $runtimeRoot 'native\DekoyPlayer\build\bin\libmpv-2.dll')).Hash -cne '94FB87247732C59915CD59808BC582E843A71C22214B7B6C1E5563AA8149CEF4'){throw 'Unexpected installer media runtime'}
 $exe=Join-Path $built $name
 $sum=((Get-Content -LiteralPath "$exe.sha256" -Raw).Trim() -split '\s+')[0]
 if((Get-FileHash -LiteralPath $exe).Hash -ine $sum){throw 'Installer checksum mismatch'}
 # Short fixture path keeps the Mark of the Web stream below legacy Win32 path limits.
 $test=Join-Path $env:TEMP ('dekoy-ui-'+[guid]::NewGuid().ToString('N').Substring(0,8))
 New-Item -ItemType Directory -Path $test|Out-Null
 $source=Join-Path $built 'extract\$_1_'
 Copy-Item -LiteralPath @("$source\ui","$source\Microsoft.Web.WebView2.Core.dll","$source\Microsoft.Web.WebView2.WinForms.dll","$source\WebView2Loader.dll","$source\BouncyCastle.Cryptography.dll") -Destination $test -Recurse
 $web=Join-Path $test 'WebFiles.cs'
 Get-Content -LiteralPath "$built\Build.cs"|Where-Object {$_.StartsWith('class WebFiles ')}|Set-Content -LiteralPath $web -Encoding utf8
 $entry=Join-Path $test 'ReplacementEntry.cs'
 & node (Join-Path $PSScriptRoot 'adapt-entry-tests.cjs') "$win\tests\Entry.cs" $entry
 if($LASTEXITCODE){throw 'Windows fixture staging failed'}
 $csc="$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
 & $csc /nologo /codepage:65001 /platform:x64 /define:CATALOG_CHECK,TEST,ENTRY_FIXTURE /main:CatalogCheck "/out:$test\Gate.exe" /r:System.Windows.Forms.dll /r:System.Drawing.dll "/r:$test\Microsoft.Web.WebView2.Core.dll" "/r:$test\Microsoft.Web.WebView2.WinForms.dll" /r:System.Net.Http.dll "/r:$test\BouncyCastle.Cryptography.dll" $web "$win\tests\Tests.cs" "$win\src\Profile.cs" "$win\src\Bridge.cs" "$win\src\Policy.cs" "$win\src\CatalogNetwork.cs" "$win\src\DesktopCatalogRoutes.cs" "$win\src\Update.cs" "$win\src\TrailerPolicy.cs" "$win\src\TrailerSurface.cs" "$PSScriptRoot\TrailerCheck.cs" "$win\src\EpisodeVideoSurface.cs" "$PSScriptRoot\InlineViewCheck.cs" "$PSScriptRoot\InlinePlaybackCheck.cs" "$win\src\NativePlayerPipe.cs" /r:System.Web.Extensions.dll $entry
 if($LASTEXITCODE){throw 'Windows release fixture compile failed'}
 & "$test\Gate.exe"
 if($LASTEXITCODE){throw 'Packaged updater UI/signature/download checks failed'}
 if($VerifyOnly){Write-Output 'Verify-only: unsigned package and inert WebView2 updater flow passed. No sign request was emitted.';return}
 # A candidate may only be passed onwards after the remaining review gate exists and matches this binary.
 $releaseCheck=Join-Path $PSScriptRoot 'verify-distribution-package.ps1'
 if(!(Test-Path -LiteralPath $releaseCheck -PathType Leaf)){throw 'Production hold: complete installer validation gate is missing'}
 & pwsh -NoProfile -File $releaseCheck -Checkout $root -BuildResult $built
 if($LASTEXITCODE){throw 'Production installer validation did not pass'}
 $out=Join-Path $win "bootstrap-$v"
 New-Item -ItemType Directory -Path $out|Out-Null
 foreach($f in @($name,"$name.sha256")){Copy-Item -LiteralPath (Join-Path $built $f) -Destination $out}
 $request=& node stage.cjs --request
 if($LASTEXITCODE){throw 'Signing-input generation did not pass'}
 $request|Set-Content -LiteralPath (Join-Path $out 'public-request.json') -Encoding utf8NoBOM
}finally{Pop-Location}
