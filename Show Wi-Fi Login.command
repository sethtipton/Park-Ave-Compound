#!/bin/zsh
/usr/bin/osascript <<'APPLESCRIPT'
set hostName to do shell script "/usr/bin/plutil -extract hostname raw -o - \"$HOME/Library/Application Support/Park Avenue WiFi/network.json\""
set pass to do shell script "cat \"$HOME/Library/Application Support/Park Avenue WiFi/password\""
display dialog "https://" & hostName & ":4479/" & return & return & "Username    park" & return & "Password    " & pass buttons {"Done"} default button "Done" with title "Park Avenue • Home Wi-Fi"
APPLESCRIPT
