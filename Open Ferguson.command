#!/bin/zsh
cd "$(dirname "$0")" || exit 1
url=http://127.0.0.1:8113/
if /usr/bin/curl --max-time 2 --silent --fail "$url" >/dev/null; then
  /usr/bin/open "$url"
  exit
fi
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if [[ -s "$HOME/.nvm/nvm.sh" ]]; then source "$HOME/.nvm/nvm.sh"; fi
unset TWIN_SITE
exec npm run ferguson -- --open
