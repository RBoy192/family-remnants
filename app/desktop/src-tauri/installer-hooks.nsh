; Runs before the installer copies files. If Family Remnants is open, ask it to close,
; and if it stays open, ask the person to close it, with Retry / Cancel.
!macro NSIS_HOOK_PREINSTALL
  frcheck:
    nsExec::ExecToStack 'cmd /c tasklist /FI "IMAGENAME eq ${MAINBINARYNAME}.exe" /NH | find /I "${MAINBINARYNAME}.exe"'
    Pop $0
    Pop $1
    ${If} $0 == "0"
      ; polite close first (no /F), then give it a moment
      nsExec::Exec 'taskkill /IM "${MAINBINARYNAME}.exe"'
      Pop $0
      Sleep 2500
      nsExec::ExecToStack 'cmd /c tasklist /FI "IMAGENAME eq ${MAINBINARYNAME}.exe" /NH | find /I "${MAINBINARYNAME}.exe"'
      Pop $0
      Pop $1
      ${If} $0 == "0"
        MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Family Remnants is still open.$\r$\n$\r$\nPlease close every Family Remnants window (also check the taskbar tray and Task Manager), then click Retry to continue the installation." /SD IDCANCEL IDRETRY frcheck
        Abort
      ${EndIf}
    ${EndIf}
!macroend
