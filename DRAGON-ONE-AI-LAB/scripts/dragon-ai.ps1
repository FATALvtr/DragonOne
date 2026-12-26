param(
    [ValidateSet("analyze")]
    [string]$Action = "analyze"
)

$ErrorActionPreference = "Continue"
$lab = "D:\DRAGON-ONE-AI-LAB"

$projects = @(
    "C:\DRAGON-ONE",
    "D:\DRAGON-ONE",
    "D:\DRAGON-ONE-BACKUP-20261224-173654"
)

$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$report = "$lab\reports\analysis-$stamp.txt"

Start-Transcript -Path $report -Force | Out-Null

Write-Host "=== DRAGON ONE AI LAB ===" -ForegroundColor Cyan

foreach ($repo in $projects) {
    Write-Host "`nPROJETO: $repo"

    if (!(Test-Path $repo)) {
        Write-Host "Pasta não encontrada"
        continue
    }

    if (Test-Path "$repo\.git") {
        git -C $repo status --short --branch
        git -C $repo log -5 --oneline --decorate
        git -C $repo diff --stat
        git -C $repo ls-files --others --exclude-standard
    }
    else {
        Write-Host "Sem histórico Git"
    }

    Get-ChildItem $repo -Force |
        Select-Object Name, Mode
}

Write-Host "`n=== OLLAMA ==="

try {
    Invoke-RestMethod "http://127.0.0.1:11434/api/version"
    Invoke-RestMethod "http://127.0.0.1:11434/api/tags" |
        Select-Object -ExpandProperty models |
        Select-Object name, size
}
catch {
    Write-Host "Ollama indisponível: $_"
}

Stop-Transcript | Out-Null

Write-Host "`nRelatório criado: $report" -ForegroundColor Green
