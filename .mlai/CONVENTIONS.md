# Conventions

## Guards (added after a mistake repeated)
- Before finishing, stop the servers and background commands you started; long-lived work goes in a job or the preview.
- Fix overflow, clipped text, overlap and low contrast that the browser check reports before calling UI work done.
- Report a test, build or fix as passing only after running it in the same task; quote the command and its result, and write "Not verified:" otherwise.
- Never report success while a current check fails; name the failing check in the final message.

## Configurator
- The share/deep link is the readable named form `/compose?case=&dial=&markers=&strap=&engraving=`; `sharePath`, `shareUrl` and the address-bar `replaceState` all write it (`src/data/configurator.ts`).
- The older compact `?c=<code>` link stays readable in `readConfig`, so links already sent keep working. Do not drop that reader.
