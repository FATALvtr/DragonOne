param(
    [Parameter(Mandatory = $true)]
    [string]$Task
)

$ErrorActionPreference = "Stop"

$uri = "http://127.0.0.1:11434/api/chat"
$projeto = "D:\DRAGON-ONE-AI-LAB\workspace\DRAGON-ONE"
$relatorios = "D:\DRAGON-ONE-AI-LAB\reports"

if (-not (Test-Path $projeto)) {
    throw "Workspace do Dragon One não encontrado: $projeto"
}

try {
    $null = Invoke-RestMethod `
        -Uri "http://127.0.0.1:11434/api/version" `
        -Method Get -TimeoutSec 10
}
catch {
    throw "Ollama não está disponível em localhost:11434."
}

$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$arquivo = Join-Path $relatorios "agent-$timestamp.txt"

function Invoke-DragonModel {
    param(
        [string]$Model,
        [string]$Role,
        [string]$Prompt
    )

    Write-Host "`nConsultando $Model..." -ForegroundColor Cyan

    $body = @{
        model = $Model
        stream = $false
        messages = @(
            @{
                role = "system"
                content = $Role
            },
            @{
                role = "user"
                content = $Prompt
            }
        )
        options = @{
            temperature = 0.1
        }
    } | ConvertTo-Json -Depth 8

    $response = Invoke-RestMethod `
        -Uri $uri `
        -Method Post `
        -ContentType "application/json" `
        -Body $body `
        -TimeoutSec 600

    if (-not $response.message.content) {
        throw "O modelo $Model retornou uma resposta vazia."
    }

    return $response.message.content
}

$promptExecutor = @"
TAREFA:
$Task

CONTEXTO:
Projeto Dragon One.
Workspace isolado: $projeto

Você é o agente executor.
Analise a tarefa e apresente:
1. Objetivo.
2. Arquivos que provavelmente precisam ser analisados.
3. Diagnóstico.
4. Solução proposta.
5. Riscos.
6. Testes necessários.

REGRAS:
- Não execute comandos.
- Não afirme que modificou arquivos.
- Não invente arquivos ou funcionalidades.
- Não invente regras de negócio.
- Não exponha segredos.
- Se faltar informação, informe claramente.
- Responda em português.
"@

$promptRevisor = @"
TAREFA ORIGINAL:
$Task

PROPOSTA DO AGENTE EXECUTOR:
$($script:proposta)

Você é o revisor técnico independente do Dragon One.

Analise criticamente a proposta:
1. Identifique erros técnicos.
2. Identifique riscos de segurança.
3. Identifique suposições não comprovadas.
4. Verifique se os testes propostos são suficientes.
5. Aponte o que precisa ser confirmado nos arquivos reais.
6. Dê um parecer: APROVADO, APROVADO COM RESSALVAS ou REPROVADO.

Não execute comandos.
Não invente requisitos.
Não considere uma proposta como implementação concluída.
Responda em português.
"@

try {
    $script:proposta = Invoke-DragonModel `
        -Model "qwen2.5-coder:7b" `
        -Role "Você é o agente executor de análise do Dragon One." `
        -Prompt $promptExecutor

    Write-Host "`n===== PROPOSTA DO QWEN =====" -ForegroundColor Green
    Write-Host $script:proposta

    $revisao = Invoke-DragonModel `
        -Model "deepseek-coder-v2:16b" `
        -Role "Você é o revisor técnico independente do Dragon One." `
        -Prompt $promptRevisor

    Write-Host "`n===== REVISÃO DO DEEPSEEK =====" -ForegroundColor Yellow
    Write-Host $revisao

    $conteudo = @"
DRAGON ONE AI LAB
RELATÓRIO DE ANÁLISE

Data: $(Get-Date -Format "yyyy-MM-dd HH:mm:ss")
Workspace: $projeto

========================================
TAREFA
========================================

$Task

========================================
AGENTE EXECUTOR - QWEN
========================================

$script:proposta

========================================
AGENTE REVISOR - DEEPSEEK
========================================

$revisao

========================================
ESTADO DA EXECUÇÃO
========================================

Análise realizada.
Nenhum arquivo do projeto foi modificado.
Nenhum comando gerado pelos modelos foi executado.
"@

    Set-Content -LiteralPath $arquivo -Value $conteudo -Encoding UTF8

    Write-Host "`nRelatório salvo em:" -ForegroundColor Green
    Write-Host $arquivo
}
catch {
    Write-Host "`nFalha no agente: $($_.Exception.Message)" -ForegroundColor Red
    throw
}
