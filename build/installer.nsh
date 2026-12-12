!include nsDialogs.nsh
!include LogicLib.nsh

; ---- Daftar ekstensi file media ----
!macro BV_EXT_LIST MAKRO
  !insertmacro ${MAKRO} "mp3"
  !insertmacro ${MAKRO} "wav"
  !insertmacro ${MAKRO} "flac"
  !insertmacro ${MAKRO} "m4a"
  !insertmacro ${MAKRO} "aac"
  !insertmacro ${MAKRO} "ogg"
  !insertmacro ${MAKRO} "oga"
  !insertmacro ${MAKRO} "opus"
  !insertmacro ${MAKRO} "weba"
  !insertmacro ${MAKRO} "mka"
  !insertmacro ${MAKRO} "mp4"
  !insertmacro ${MAKRO} "m4v"
  !insertmacro ${MAKRO} "mov"
  !insertmacro ${MAKRO} "webm"
  !insertmacro ${MAKRO} "mkv"
  !insertmacro ${MAKRO} "ogv"
!macroend

!macro BV_EXT_INSTALL EXT
  WriteRegStr SHCTX "Software\Classes\.${EXT}\OpenWithProgids" "BVMediaPlayer.Media" ""
  WriteRegStr SHCTX "Software\BVMediaPlayer\Capabilities\FileAssociations" ".${EXT}" "BVMediaPlayer.Media"
  ${If} $BVAsosiasi == ${BST_CHECKED}
    WriteRegStr SHCTX "Software\Classes\.${EXT}" "" "BVMediaPlayer.Media"
  ${EndIf}
!macroend

!macro BV_EXT_UNINSTALL EXT
  ReadRegStr $R0 SHCTX "Software\Classes\.${EXT}" ""
  ${If} $R0 == "BVMediaPlayer.Media"
    DeleteRegValue SHCTX "Software\Classes\.${EXT}" ""
  ${EndIf}
  DeleteRegValue SHCTX "Software\Classes\.${EXT}\OpenWithProgids" "BVMediaPlayer.Media"
!macroend

!ifndef BUILD_UNINSTALLER
  Var BVDialog
  Var BVCek
  Var BVAsosiasi
!endif

; Teks checkbox di halaman terakhir
!define MUI_FINISHPAGE_RUN_TEXT "Open BV Media Player"

; Selalu pasang untuk semua pengguna / per-machine (tanpa halaman pilihan install mode)
!macro customInstallMode
  StrCpy $isForceMachineInstall "1"
!macroend

; Setelah halaman pilih folder: halaman file association
!macro customPageAfterChangeDir
  Function BVKlikTeksAsosiasi
    Pop $0
    ${NSD_GetState} $BVCek $1
    ${If} $1 == ${BST_CHECKED}
      ${NSD_Uncheck} $BVCek
    ${Else}
      ${NSD_Check} $BVCek
    ${EndIf}
  FunctionEnd

  Function BVHalamanAsosiasi
    !insertmacro MUI_HEADER_TEXT "File Associations" "Choose which files BV Media Player should open."
    nsDialogs::Create 1018
    Pop $BVDialog
    ${If} $BVDialog == error
      Abort
    ${EndIf}
    ${NSD_CreateCheckbox} 0 12u 10u 10u ""
    Pop $BVCek
    ${NSD_Check} $BVCek
    ${NSD_CreateLabel} 16u 13u 94% 24u "Open all audio and video files (MP3, WAV, FLAC, MP4, MKV, and more) with BV Media Player"
    Pop $0
    ${NSD_AddStyle} $0 0x100
    ${NSD_OnClick} $0 BVKlikTeksAsosiasi
    ${NSD_CreateLabel} 16u 40u 94% 36u "You can change this at any time in Windows Settings > Apps > Default apps. BV Media Player will always be available in the Open with menu."
    Pop $0
    nsDialogs::Show
  FunctionEnd

  Function BVHalamanAsosiasiKeluar
    ${NSD_GetState} $BVCek $BVAsosiasi
  FunctionEnd

  Page custom BVHalamanAsosiasi BVHalamanAsosiasiKeluar
!macroend

!macro customInstall
  WriteRegStr SHCTX "Software\Classes\BVMediaPlayer.Media" "" "Media File"
  WriteRegStr SHCTX "Software\Classes\BVMediaPlayer.Media\DefaultIcon" "" "$INSTDIR\resources\file.ico,0"
  WriteRegStr SHCTX "Software\Classes\BVMediaPlayer.Media\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'
  WriteRegStr SHCTX "Software\BVMediaPlayer\Capabilities" "ApplicationName" "BV Media Player"
  WriteRegStr SHCTX "Software\BVMediaPlayer\Capabilities" "ApplicationDescription" "Simple audio and video player"
  WriteRegStr SHCTX "Software\RegisteredApplications" "BV Media Player" "Software\BVMediaPlayer\Capabilities"
  !insertmacro BV_EXT_LIST BV_EXT_INSTALL
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend

!macro customUnInstall
  !insertmacro BV_EXT_LIST BV_EXT_UNINSTALL
  DeleteRegKey SHCTX "Software\Classes\BVMediaPlayer.Media"
  DeleteRegKey SHCTX "Software\BVMediaPlayer"
  DeleteRegValue SHCTX "Software\RegisteredApplications" "BV Media Player"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend