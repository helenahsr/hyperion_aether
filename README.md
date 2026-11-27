# Hyperion Aether

Interface estilo console para transformar o PC conectado à TV em uma central de entretenimento controlada 100% pelo gamepad — integrando jogos, launchers, streamings, teclado virtual global e modo mouse.

## Recursos

- **Navegação estilo Console / Smart TV:** prateleiras horizontais separadas por categoria (*Streamings*, *Launchers de Jogo*, *Jogos*, *Música* e *Outros*) com rolagem suave, áudio sintetizado e fundo animado dinâmico que acompanha a cor e a capa do item selecionado.
- **Abertura automática na TV:** detecta e abre em tela cheia no monitor secundário (com fallback automático para o monitor principal e atalho rápido para alternar telas).
- **Teclado Virtual Global (`L3 + R3`):** funciona sobre qualquer aplicativo, jogo ou launcher sem roubar o foco da janela ativa, com suporte a maiúsculas e símbolos.
- **Modo Mouse Global (`Back + Start`):** controla o cursor, cliques e rolagem diretamente pelo controle (com estacionamento automático do ponteiro ao desativar).
- **Gerenciador de Biblioteca integrado:** adicione executáveis (`.exe`, `.lnk`, `.bat`), sites ou protocolos do Windows (`netflix:`, `spotify:`, `steam://`) com capas personalizadas diretamente pela interface.
- **Suporte nativo ao YouTube TV:** navegação direta pelo controle com retorno seguro ao menu.

## Controles e Atalhos

| Ação | Controle (XInput) | Teclado |
| --- | --- | --- |
| Navegar entre prateleiras e cards | `D-Pad` ou `Analógico Esquerdo` | `Setas` (`Q` / `E` muda prateleira) |
| Abrir aplicativo / Confirmar | `A` | `Enter` |
| Voltar / Cancelar | `B` | `Esc` |
| Gerenciar Biblioteca | `Y` | `M` |
| Voltar ao menu (dentro de apps web) | `LB + RB` | `Home` |
| Abrir / Fechar Teclado Virtual | `L3 + R3` | `Ctrl + Shift + K` |
| Ligar / Desligar Modo Mouse | `Back (Select) + Start` | `Ctrl + Shift + M` |
| Alternar Monitor (PC ↔ TV) | — | `Ctrl + Shift + D` |

### No Modo Mouse
- **Analógico Esquerdo:** mover cursor
- **Analógico Direito:** rolar página (scroll)
- **`A` ou `RT`:** clique esquerdo (segurar para arrastar)
- **`X` ou `LT`:** clique direito

## Instalação (Windows)

1. Acesse a aba **[Releases](https://github.com/SEU-USUARIO/hyperion-aether/releases)** e baixe o instalador `Hyperion Aether Setup.exe`.
2. Execute o instalador.
   > **Aviso do Windows SmartScreen:** como o executável é de código aberto e não possui certificado digital comercial, o Windows pode exibir a tela *"O Windows protegeu o computador"*. Clique em **Mais informações** → **Executar assim mesmo**.
3. O aplicativo já inclui o bridge de controle embutido — não é necessário instalar Node.js nem Python.

## Desenvolvimento e Build

### Pré-requisitos
- **Windows 10/11**
- [Node.js](https://nodejs.org/) (v18+)
- [Python](https://www.python.org/) (v3.10+) e `pyinstaller` (para compilar o bridge)

### Rodando em modo de desenvolvimento

```bash
git clone [https://github.com/SEU-USUARIO/hyperion-aether.git](https://github.com/SEU-USUARIO/hyperion-aether.git)
cd hyperion-aether
npm install
npm start