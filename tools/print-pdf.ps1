# Print stunden/*.html to a PDF next to it, using headless Microsoft Edge.
# Usage: powershell -File tools\print-pdf.ps1 [-Datei name]   (run python build.py first)
# A sheet the browser did not write keeps its old PDF and the run ends with exit code 1.
param(
    [string]$Datei = "*",
    [string]$Ordner = (Join-Path (Split-Path -Parent $PSScriptRoot) "stunden"),
    [string]$Browser = ""
)

if (-not $Browser) {
    $Browser = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
    if (-not (Test-Path -LiteralPath $Browser)) { $Browser = "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe" }
}
if (-not (Test-Path -LiteralPath $Browser)) { Write-Host "FEHLER: Microsoft Edge nicht gefunden."; exit 1 }

$name = $Datei -replace '\.html$', ''
$blaetter = @(Get-ChildItem -LiteralPath $Ordner -Filter "$name.html")
if ($blaetter.Count -eq 0) { Write-Host "FEHLER: keine Datei $name.html in $Ordner"; exit 1 }

$fehler = 0
foreach ($blatt in $blaetter) {
    $pdf = [IO.Path]::ChangeExtension($blatt.FullName, ".pdf")
    $neu = [IO.Path]::ChangeExtension($blatt.FullName, ".neu.pdf")
    # In an address '#' starts a fragment and '%20' is a space: unescaped, Edge prints its error page or nothing.
    $url = "file:///" + ($blatt.FullName -replace '\\', '/' -replace '%', '%25' -replace '#', '%23')
    if (Test-Path -LiteralPath $neu) { Remove-Item -LiteralPath $neu -Force }
    Start-Process -FilePath $Browser -Wait -ArgumentList @(
        "--headless", "--disable-gpu", "--no-pdf-header-footer", "--print-to-pdf=`"$neu`"", "`"$url`"")
    if (-not ((Test-Path -LiteralPath $neu) -and (Get-Item -LiteralPath $neu).Length -gt 0)) {
        Write-Host "FEHLER: $($blatt.Name) wurde nicht gedruckt - die alte PDF bleibt, wie sie war."
        $fehler++
        continue
    }
    try {
        Move-Item -LiteralPath $neu -Destination $pdf -Force -ErrorAction Stop
        Write-Host "PDF: $($blatt.Name) -> $([IO.Path]::GetFileName($pdf))"
    }
    catch {
        Write-Host "FEHLER: $([IO.Path]::GetFileName($pdf)) laesst sich nicht ersetzen (noch geoeffnet?) - die alte PDF bleibt."
        Remove-Item -LiteralPath $neu -Force -ErrorAction SilentlyContinue
        $fehler++
    }
}
if ($fehler -gt 0) { Write-Host "FEHLER: $fehler von $($blaetter.Count) nicht gedruckt."; exit 1 }
exit 0
