#!/bin/zsh
cd "${0:A:h}" || exit 1
if ! command -v node >/dev/null; then
  source "$HOME/.nvm/nvm.sh"
fi
node tools/add-shared.mjs
