// Interface translations. English is the reference; a missing key falls back to it.
// Strings used with data-i18n-html are trusted markup from this file only, never user input.

const en = {
  'a11y.skip': 'Skip to content',
  'lang.auto': 'Automatic',
  'theme.toLight': 'Switch to light appearance',
  'theme.toDark': 'Switch to dark appearance',
  'common.cancel': 'Cancel',
  'common.close': 'Close',
  'common.guest': 'Guest',
  'common.someone': 'Someone',

  'nav.main': 'Main navigation',
  'nav.home': 'SimpleShare home',
  'nav.how': 'How it works',

  'home.kicker': 'A little closer, from anywhere',
  'home.title': 'Good things are<br />better <em>shared.</em>',
  'home.lede':
    'The game. The idea. The thing you have to show.<br class="desktop-break" /> Open a room and bring your screen along.',
  'home.create': 'Create a room',
  'home.explore': 'Explore the room',
  'home.trust': 'No account. No install. Just a link.',
  'home.joinLabel': 'Already have an invite?',
  'home.joinPlaceholder': 'Paste a room link…',
  'home.joinButton': 'Join room',
  'home.caption': 'YOUR SCREEN. THEIR FRONT ROW.',
  'home.illustration': 'Illustration of a shared screen room',
  'home.illustrationTime': 'Friday evening',
  'home.screenPreview': 'SCREEN PREVIEW',
  'home.artType': 'same screen.<br /><em>good company.</em>',
  'home.artCredit': 'A SIMPLESHARE ILLUSTRATION',
  'home.everyone': 'Everyone’s here.',
  'home.visualNote': 'A room for whatever<br />you’re into.',
  'home.phoneNote':
    '<strong>Watching from your phone? Come on in.</strong><br />Screen capture depends on your browser. A desktop works best for sharing.',
  'home.takeLook': 'Take a look',
  'home.footer': 'SimpleShare. A screen, a link, your people.',
  'home.openSource': 'Open source',

  'how.kicker': 'Less setup. More together.',
  'how.title': 'Three steps.<br />You’re there.',
  'how.step1Title': 'Make a little space.',
  'how.step1Text': 'Create a room in your browser. It’s yours for as long as you’re together.',
  'how.step2Title': 'Send the link.',
  'how.step2Text': 'Bring up to 10 people. Anyone with the invite can join and share.',
  'how.step3Title': 'Show your world.',
  'how.step3Text': 'Pick a screen, window, tab, or your camera. Your friends choose what to watch.',

  'saved.kicker': 'Kept on this device',
  'saved.title': 'Your rooms',
  'saved.note': 'Saved names stay in this browser. Nobody else sees them.',
  'saved.direct': 'Direct room',
  'saved.opened': 'opened {when}',
  'saved.remove': 'Remove',
  'saved.confirmRemove': 'Remove?',
  'saved.renameNamed': 'Rename {name}',
  'saved.removeNamed': 'Remove {name}',

  'join.format': 'Paste a complete room link or a valid room code.',
  'join.protocol': 'Use an http or https room link.',
  'join.room': 'That link doesn’t contain a valid room. Copy the invite from SimpleShare.',

  'room.label': 'LINK-ONLY ROOM',
  'room.directLabel': 'DIRECT ROOM',
  'room.savedLabel': 'SAVED ROOM',
  'room.savedDirectLabel': 'SAVED DIRECT ROOM',
  'room.sampleLabel': 'SAMPLE ROOM',
  'room.code': 'Room {start} · {end}',
  'room.previewTitle': 'The preview room',
  'room.previewDocTitle': 'Room preview · SimpleShare',
  'room.invite': 'Invite people',
  'room.openSettings': 'Open settings',
  'room.previewBanner':
    'This is a preview with sample content. Make a room to share with your people.',
  'room.sharedScreens': 'Shared screens',
  'room.sharedScreensHeading': 'Shared screens',
  'room.errorTitle': 'Couldn’t connect to this room',
  'room.retry': 'Try again',
  'room.tryDirect': 'Try direct connection',
  'room.emptyKicker': 'YOU’RE IN GOOD COMPANY',
  'room.emptyTitle': 'A little space to share.',
  'room.emptyText': 'Pick a screen or invite your people.<br />The best part is what you bring.',
  'room.emptyTitleWatch': 'Your front row is ready.',
  'room.emptyTextWatch':
    'Invite someone to share a screen. You can watch here, and share from a supported desktop browser.',
  'room.copyInvite': 'Copy invite link',
  'room.otherScreens': 'Other shared screens',
  'room.previous': 'Previous',
  'room.next': 'Next',
  'room.previousScreens': 'Previous screens',
  'room.nextScreens': 'Next screens',
  'room.hintEmpty': 'A front row for everyone.',
  'room.hintScreens': 'Choose a screen. Make yourself comfortable.',

  'people.label': 'People in this room',
  'people.title': 'Your people',
  'people.show': 'Show people',
  'people.hide': 'Hide people',
  'people.description': 'Anyone with the link can join.',
  'people.inviteTip': 'Good company starts<br />with a simple invite.',
  'people.copyLink': 'Copy link',
  'people.you': '{name} (you)',
  'people.sharing': 'Sharing a screen',
  'people.camera': 'Camera on',
  'people.both': 'Screen and camera',
  'people.watching': 'Here to watch',
  'people.live': 'LIVE',

  'dock.label': 'Room controls',
  'dock.yourName': 'Your name',
  'dock.camera': 'Camera',
  'dock.cameraOn': 'Camera on',
  'dock.cameraStart': 'Share your camera',
  'dock.cameraStop': 'Turn off your camera',
  'dock.cameraUnsupported': 'This browser can’t share a camera here.',
  'dock.cameraServiceOld':
    'Camera sharing needs the updated room service. Ask the owner to deploy the new Worker.',
  'dock.audio': 'Audio',
  'dock.audioIncluded': 'Source audio will be included when you share',
  'dock.audioExcluded': 'Source audio is off for your next share',
  'dock.audioLive': 'Your shared audio is on. Select to mute it.',
  'dock.audioMuted': 'Your shared audio is muted. Select to unmute it.',
  'dock.audioUnavailable': 'Audio was off when you started. Stop and share again to include it.',
  'dock.share': 'Share screen',
  'dock.stop': 'Stop sharing',
  'dock.leave': 'Leave room',
  'dock.shareTitle': 'Choose a screen, window, or tab',
  'dock.shareUnsupported': 'This browser can watch screens. Use a desktop browser to share.',
  'dock.hint': 'Your screen stays yours until you share.',
  'dock.hintWatchOnly': 'Watch here. Share from a supported desktop browser.',
  'dock.muteAll': 'Mute all shared audio',
  'dock.unmuteAll': 'Unmute shared audio master',

  'self.inRoom': 'You · In the room',
  'self.sharing': 'You · Sharing your screen',
  'self.camera': 'You · Camera on',
  'self.sharingBoth': 'You · Screen and camera',

  'status.connecting': 'Connecting…',
  'status.connected': 'Connected',
  'status.sharing': 'Sharing',
  'status.publishing': 'Publishing',
  'status.localPreview': 'Local preview',
  'status.preview': 'Preview',
  'status.reconnecting': 'Reconnecting',
  'status.reconnectingMedia': 'Reconnecting media',
  'status.mediaUnavailable': 'Media unavailable',
  'status.notConnected': 'Not connected',
  'status.offline': 'Offline',
  'status.connectedP2P': 'Connected · P2P',
  'status.sharingP2P': 'Sharing · P2P',
  'status.reconnectingP2P': 'Reconnecting · P2P',
  'status.p2pOffline': 'P2P offline',

  'tile.you': '{name} (you)',
  'tile.yourCamera': '{name} (you) · Camera',
  'tile.camera': '{name} · Camera',
  'tile.isLive': '{name} is live',
  'tile.cameraLive': '{name}’s camera is on',
  'tile.ariaScreen': '{name} screen',
  'tile.ariaCamera': '{name} camera',
  'tile.videoScreen': 'Shared screen',
  'tile.videoCamera': 'Shared camera',
  'tile.watch': 'Watch Stream',
  'tile.watchCamera': 'Watch camera',
  'tile.starting': 'Starting…',
  'tile.audio': 'Audio',
  'tile.cameraMeta': 'Camera',
  'tile.volume': 'Volume',
  'tile.volumeGroup': 'Shared audio volume',
  'tile.streamVolume': 'Stream volume',
  'tile.audioVolume': 'Audio volume',
  'tile.muteAudio': 'Mute shared audio',
  'tile.unmuteAudio': 'Unmute shared audio',
  'tile.enableAudio': 'Enable shared audio',
  'tile.focus': 'Focus this stream',
  'tile.returnToGrid': 'Return to grid',
  'tile.fullscreen': 'Full screen',
  'tile.close': 'Close',
  'tile.connecting': 'Connecting…',
  'tile.reconnecting': 'Reconnecting this stream…',
  'tile.noVideoYet': 'No video yet — retrying…',
  'tile.videoFailed': 'Video couldn’t connect. Retrying…',
  'tile.connectingDirect': 'Connecting directly…',
  'tile.needsRelay': 'No direct route — this network may need a relay.',
  'tile.noDirectRoute': 'No direct route to this peer.',

  'settings.kicker': 'MAKE YOURSELF AT HOME',
  'settings.title': 'Settings',
  'settings.close': 'Close settings',
  'settings.you': 'You',
  'settings.displayName': 'Display name',
  'settings.sharing': 'Sharing',
  'settings.quality': 'Picture quality',
  'settings.q720p30': '720p · 30 fps · Lighter',
  'settings.q720p60': '720p · 60 fps · Balanced',
  'settings.q1080p60': '1080p · 60 fps · Sharper',
  'settings.optimize': 'Optimize for',
  'settings.motion': 'Motion & games',
  'settings.detail': 'Text & detail',
  'settings.helpIdle':
    'Quality preferences apply to the next share. Audio availability depends on your browser.',
  'settings.helpSharing': 'Stop sharing to change capture preferences.',
  'settings.helpUnsupported':
    'This browser can watch shared screens. To share your own, open this room on a supported desktop browser.',
  'audio.includeSource': 'Include source audio',
  'audio.close': 'Close audio sources',
  'settings.audioMoved':
    'Open Audio beside Share screen to add another audio source and adjust its mix.',
  'settings.camera': 'Camera',
  'settings.cameraSource': 'Camera source',
  'settings.cameraDefault': 'Default camera',
  'settings.cameraNumber': 'Camera {n}',
  'settings.cameraHelp':
    'Your camera is shared as its own picture, without a microphone. Start it from the Camera button.',
  'settings.audioSources': 'Audio sources',
  'settings.removeExtra': 'Remove extra audio',
  'settings.screenAudio': 'Screen audio',
  'settings.extraAudio': 'Extra audio',
  'settings.listening': 'Listening',
  'settings.masterVolume': 'Master playback volume',
  'settings.presence': 'Presence sounds',
  'settings.presenceHelp': 'A small cue when people arrive or start sharing.',
  'settings.appearance': 'Appearance',
  'settings.light': 'Light',
  'settings.dark': 'Dark',
  'settings.language': 'Language',
  'settings.advanced': 'Connection & diagnostics',
  'settings.connMode': 'Connection mode',
  'settings.connCloud': 'Cloudflare · One upload',
  'settings.connDirect': 'Direct · Upload per viewer',
  'settings.usage': 'Estimated usage',
  'settings.inviteLink': 'Invite link',
  'settings.directNote':
    'Direct rooms use encrypted signaling through public brokers and a public relay when needed. Your upload grows with each viewer. Everyone must use the same direct invite link. Availability is not guaranteed.',
  'settings.cloudNote':
    'Media is relayed by Cloudflare. One upload regardless of viewer count, and a relay for peers behind strict NAT. Counts against your bandwidth cap.',

  'audio.add': 'Add audio source',
  'audio.change': 'Change audio source',
  'audio.choosing': 'Choosing audio…',
  'audio.listenOnly':
    'You can listen here. Additional capture requires a supported desktop browser.',
  'audio.added': 'Added: {label}',
  'audio.tabOrApp': 'Tab or app audio',
  'audio.chooseAnother': 'Choose another tab or app and enable its audio. Only its sound is added.',
  'audio.startFirst': 'Start sharing with source audio enabled, then add another tab or app here.',
  'audio.noWholeScreen':
    'Choose a specific tab or app for additional audio, rather than a whole screen.',
  'audio.noLiveAudio':
    'That source did not provide live audio. Select a tab or app with audio enabled.',

  'saveRoom.kicker': 'ONLY ON THIS DEVICE',
  'saveRoom.title': 'Save this room',
  'saveRoom.rename': 'Rename saved room',
  'saveRoom.name': 'Room name',
  'saveRoom.help':
    'The name is only for you. It’s stored in this browser and never sent to the room.',
  'saveRoom.save': 'Save room',
  'saveRoom.remove': 'Remove from your rooms',
  'saveRoom.saved': 'Saved as “{name}”.',
  'saveRoom.removed': 'Removed from your rooms.',
  'saveRoom.failed': 'This browser couldn’t save the room. Check that site storage is allowed.',

  'log.title': 'Activity log',
  'log.open': 'Open activity log',
  'log.close': 'Close activity log',
  'log.description': 'Connection details for troubleshooting.',

  'notices.label': 'Site notifications',
  'notices.maintenance': 'Maintenance in progress',
  'notices.owner': 'From the SimpleShare owner',
  'notices.dismissMaintenance': 'Dismiss maintenance warning',
  'notices.dismissAnnouncement': 'Dismiss announcement',

  'app.title': 'SimpleShare for Windows',
  'app.text':
    'Share games and apps with native capture and app-only sound, and keep your rooms one click away.',
  'app.download': 'Get the Windows app',
  'app.later': 'Not now',
  'app.dismiss': 'Dismiss the Windows app suggestion',

  'budget.idle': 'idle',
  'budget.preview': 'Preview · No network connection',
  'budget.direct': 'Direct room · No SFU usage',
  'budget.askOwner': 'check with the owner',
  'budget.unavailable':
    'Usage protection is temporarily unavailable. Sharing is paused; try again shortly.',
  'budget.capped':
    'Bandwidth cap reached: {used} of {cap} GB used this billing cycle. Next reset: {reset}. New media is paused to protect the account.',

  'demo.you': 'You',
  'demo.sampleScreen': 'Alex · Sample screen',
  'demo.illustration': 'Illustration',
  'demo.art1': 'same screen.',
  'demo.art2': 'good company.',
  'demo.art3': 'ILLUSTRATION · ROOM PREVIEW',

  'error.capacity':
    'The room service is at capacity. Try again later, or invite everyone using a direct room link.',
  'error.direct': 'Direct signaling couldn’t connect. Try again, or create a Cloudflare room.',
  'error.config': 'The app configuration couldn’t load. Check your connection and try again.',
  'error.noService':
    'This deployment needs a room service. The owner can set ROOM_API_URL. You can also try a direct room and send its new link to everyone.',
  'error.noRealtime': 'The room service needs Cloudflare Realtime credentials.',
  'error.full': 'This room has 10 people already. Ask someone to leave, or create a new room.',
  'error.rateLimited': 'Too many attempts in a short time. Wait a moment, then try again.',
  'error.connect': 'Couldn’t connect. Check your connection and try again.',
  'error.connectDetail': 'Couldn’t connect: {detail}',
  'error.interrupted': 'Something interrupted the room. Try again.',

  'toast.stillReconnecting': 'Still trying to reconnect…',
  'toast.mediaUnavailable': 'Media service is unavailable.',
  'toast.captureFailed': 'Could not start sharing.',
  'toast.noVideo': 'No video track was captured.',
  'toast.systemAudioBlocked':
    'Full-screen system audio was blocked to prevent other apps leaking into this stream. Share the app window or browser tab for localized audio.',
  'toast.audioPickWindow': 'For localized audio, share the specific app window or browser tab.',
  'toast.audioUnavailable':
    'This browser did not provide audio for that source. Chrome/Edge work best for window/tab audio.',
  'toast.captureEnded':
    'Screen capture ended. If your game changed fullscreen modes, share its display instead.',
  'toast.extraAudioEnded': 'The additional audio source ended. Your screen is still sharing.',
  'toast.shareAudioOn': 'Your shared audio is on.',
  'toast.shareAudioOff': 'Your shared audio is muted. Your picture is still live.',
  'toast.publishTimeout':
    'Your screen could not connect within 60 seconds. Open the room log for the actual connection error, then try again.',
  'toast.cameraTimeout':
    'Your camera could not connect within 60 seconds. Open the room log for details, then try again.',
  'toast.publishFailed': 'Video publish failed: {reason}',
  'toast.audioPublishFailed': 'Video is live, but shared audio failed to publish.',
  'toast.shareFailed': 'Couldn’t share your screen. Capture has stopped. Try again.',
  'toast.cameraDenied':
    'Camera access was blocked. Allow the camera for this site in your browser, then try again.',
  'toast.cameraMissing': 'No camera was found. Connect one, then try again.',
  'toast.cameraBusy': 'Your camera is in use by another app. Close it there, then try again.',
  'toast.cameraFailed': 'Couldn’t start your camera. Try again.',
  'toast.cameraEnded': 'Your camera stopped. It may have been disconnected.',
  'toast.watchLimit': 'You can watch up to 3 screens at once. Close one to watch another.',
  'toast.watchLimitCamera': 'You can watch up to 4 cameras at once. Close one to watch another.',
  'toast.noFullscreen': 'Full screen isn’t available in this browser.',
  'toast.fullscreenFailed': 'Couldn’t enter full screen.',
  'toast.noAudioStreams': 'No watched stream is sharing audio right now.',
  'toast.streamFailed': '{name} could not connect. Select Watch to retry.',
  'toast.invalidRoom': 'That room link isn’t valid. Paste a new invite below.',
  'toast.previewInvite': 'This is a preview. Create a room to invite your people.',
  'toast.inviteCopied': 'Invite link copied. Bring your people.',
  'toast.copyFallback':
    'Couldn’t copy automatically. Your invite is selected in settings; copy it there.',
  'toast.stopBeforeMode': 'Stop sharing before changing the connection.',
  'toast.directConnected': 'Direct room connected. Invite everyone with this room’s direct link.',
};

const ptBR = {
  'a11y.skip': 'Pular para o conteúdo',
  'lang.auto': 'Automático',
  'theme.toLight': 'Mudar para o tema claro',
  'theme.toDark': 'Mudar para o tema escuro',
  'common.cancel': 'Cancelar',
  'common.close': 'Fechar',
  'common.guest': 'Convidado',
  'common.someone': 'Alguém',

  'nav.main': 'Navegação principal',
  'nav.home': 'Início do SimpleShare',
  'nav.how': 'Como funciona',

  'home.kicker': 'Um pouco mais perto, de qualquer lugar',
  'home.title': 'Coisas boas são<br />melhores <em>compartilhadas.</em>',
  'home.lede':
    'O jogo. A ideia. Aquilo que você precisa mostrar.<br class="desktop-break" /> Abra uma sala e leve sua tela junto.',
  'home.create': 'Criar uma sala',
  'home.explore': 'Conhecer a sala',
  'home.trust': 'Sem conta. Sem instalação. Só um link.',
  'home.joinLabel': 'Já tem um convite?',
  'home.joinPlaceholder': 'Cole o link de uma sala…',
  'home.joinButton': 'Entrar na sala',
  'home.caption': 'SUA TELA. A PRIMEIRA FILA DELES.',
  'home.illustration': 'Ilustração de uma sala com tela compartilhada',
  'home.illustrationTime': 'Sexta à noite',
  'home.screenPreview': 'PRÉVIA DA TELA',
  'home.artType': 'mesma tela.<br /><em>boa companhia.</em>',
  'home.artCredit': 'UMA ILUSTRAÇÃO SIMPLESHARE',
  'home.everyone': 'Todo mundo chegou.',
  'home.visualNote': 'Uma sala para o que<br />você curtir.',
  'home.phoneNote':
    '<strong>Assistindo pelo celular? Pode entrar.</strong><br />A captura de tela depende do navegador. Para compartilhar, um computador funciona melhor.',
  'home.takeLook': 'Dar uma olhada',
  'home.footer': 'SimpleShare. Uma tela, um link, sua turma.',
  'home.openSource': 'Código aberto',

  'how.kicker': 'Menos configuração. Mais juntos.',
  'how.title': 'Três passos.<br />Pronto.',
  'how.step1Title': 'Abra um espacinho.',
  'how.step1Text': 'Crie uma sala no navegador. Ela é sua enquanto vocês estiverem juntos.',
  'how.step2Title': 'Envie o link.',
  'how.step2Text': 'Chame até 10 pessoas. Quem tiver o convite pode entrar e compartilhar.',
  'how.step3Title': 'Mostre o seu mundo.',
  'how.step3Text':
    'Escolha uma tela, janela, aba ou sua câmera. Seus amigos escolhem o que assistir.',

  'saved.kicker': 'Guardadas neste dispositivo',
  'saved.title': 'Suas salas',
  'saved.note': 'Os nomes salvos ficam neste navegador. Ninguém mais os vê.',
  'saved.direct': 'Sala direta',
  'saved.opened': 'aberta {when}',
  'saved.remove': 'Remover',
  'saved.confirmRemove': 'Remover?',
  'saved.renameNamed': 'Renomear {name}',
  'saved.removeNamed': 'Remover {name}',

  'join.format': 'Cole o link completo de uma sala ou um código de sala válido.',
  'join.protocol': 'Use um link de sala http ou https.',
  'join.room': 'Esse link não contém uma sala válida. Copie o convite pelo SimpleShare.',

  'room.label': 'SALA SÓ COM LINK',
  'room.directLabel': 'SALA DIRETA',
  'room.savedLabel': 'SALA SALVA',
  'room.savedDirectLabel': 'SALA DIRETA SALVA',
  'room.sampleLabel': 'SALA DE EXEMPLO',
  'room.code': 'Sala {start} · {end}',
  'room.previewTitle': 'A sala de demonstração',
  'room.previewDocTitle': 'Prévia da sala · SimpleShare',
  'room.invite': 'Convidar pessoas',
  'room.openSettings': 'Abrir configurações',
  'room.previewBanner':
    'Esta é uma prévia com conteúdo de exemplo. Crie uma sala para compartilhar com sua turma.',
  'room.sharedScreens': 'Telas compartilhadas',
  'room.sharedScreensHeading': 'Telas compartilhadas',
  'room.errorTitle': 'Não foi possível conectar a esta sala',
  'room.retry': 'Tentar de novo',
  'room.tryDirect': 'Tentar conexão direta',
  'room.emptyKicker': 'VOCÊ ESTÁ EM BOA COMPANHIA',
  'room.emptyTitle': 'Um espacinho para compartilhar.',
  'room.emptyText': 'Escolha uma tela ou convide sua turma.<br />O melhor é o que você traz.',
  'room.emptyTitleWatch': 'Sua primeira fila está pronta.',
  'room.emptyTextWatch':
    'Convide alguém para compartilhar uma tela. Você pode assistir aqui e compartilhar de um navegador de computador compatível.',
  'room.copyInvite': 'Copiar link do convite',
  'room.otherScreens': 'Outras telas compartilhadas',
  'room.previous': 'Anterior',
  'room.next': 'Próxima',
  'room.previousScreens': 'Telas anteriores',
  'room.nextScreens': 'Próximas telas',
  'room.hintEmpty': 'Uma primeira fila para todo mundo.',
  'room.hintScreens': 'Escolha uma tela. Fique à vontade.',

  'people.label': 'Pessoas nesta sala',
  'people.title': 'Sua turma',
  'people.show': 'Mostrar pessoas',
  'people.hide': 'Ocultar pessoas',
  'people.description': 'Quem tiver o link pode entrar.',
  'people.inviteTip': 'Boa companhia começa<br />com um convite simples.',
  'people.copyLink': 'Copiar link',
  'people.you': '{name} (você)',
  'people.sharing': 'Compartilhando a tela',
  'people.camera': 'Câmera ligada',
  'people.both': 'Tela e câmera',
  'people.watching': 'Aqui para assistir',
  'people.live': 'AO VIVO',

  'dock.label': 'Controles da sala',
  'dock.yourName': 'Seu nome',
  'dock.camera': 'Câmera',
  'dock.cameraOn': 'Câmera ligada',
  'dock.cameraStart': 'Compartilhar sua câmera',
  'dock.cameraStop': 'Desligar sua câmera',
  'dock.cameraUnsupported': 'Este navegador não consegue compartilhar uma câmera aqui.',
  'dock.cameraServiceOld':
    'Compartilhar a câmera exige o serviço de salas atualizado. Peça ao responsável para publicar o novo Worker.',
  'dock.audio': 'Áudio',
  'dock.audioIncluded': 'O áudio da fonte será incluído quando você compartilhar',
  'dock.audioExcluded': 'O áudio da fonte está desligado para o próximo compartilhamento',
  'dock.audioLive': 'Seu áudio compartilhado está ligado. Selecione para silenciar.',
  'dock.audioMuted': 'Seu áudio compartilhado está silenciado. Selecione para reativar.',
  'dock.audioUnavailable':
    'O áudio estava desligado quando você começou. Pare e compartilhe de novo para incluí-lo.',
  'dock.share': 'Compartilhar tela',
  'dock.stop': 'Parar de compartilhar',
  'dock.leave': 'Sair da sala',
  'dock.shareTitle': 'Escolha uma tela, janela ou aba',
  'dock.shareUnsupported':
    'Este navegador pode assistir telas. Use um navegador de computador para compartilhar.',
  'dock.hint': 'Sua tela continua sua até você compartilhar.',
  'dock.hintWatchOnly': 'Assista aqui. Compartilhe de um navegador de computador compatível.',
  'dock.muteAll': 'Silenciar todo o áudio compartilhado',
  'dock.unmuteAll': 'Reativar o áudio compartilhado',

  'self.inRoom': 'Você · Na sala',
  'self.sharing': 'Você · Compartilhando a tela',
  'self.camera': 'Você · Câmera ligada',
  'self.sharingBoth': 'Você · Tela e câmera',

  'status.connecting': 'Conectando…',
  'status.connected': 'Conectado',
  'status.sharing': 'Compartilhando',
  'status.publishing': 'Publicando',
  'status.localPreview': 'Prévia local',
  'status.preview': 'Prévia',
  'status.reconnecting': 'Reconectando',
  'status.reconnectingMedia': 'Reconectando mídia',
  'status.mediaUnavailable': 'Mídia indisponível',
  'status.notConnected': 'Desconectado',
  'status.offline': 'Sem conexão',
  'status.connectedP2P': 'Conectado · P2P',
  'status.sharingP2P': 'Compartilhando · P2P',
  'status.reconnectingP2P': 'Reconectando · P2P',
  'status.p2pOffline': 'P2P sem conexão',

  'tile.you': '{name} (você)',
  'tile.yourCamera': '{name} (você) · Câmera',
  'tile.camera': '{name} · Câmera',
  'tile.isLive': '{name} está ao vivo',
  'tile.cameraLive': 'A câmera de {name} está ligada',
  'tile.ariaScreen': 'Tela de {name}',
  'tile.ariaCamera': 'Câmera de {name}',
  'tile.videoScreen': 'Tela compartilhada',
  'tile.videoCamera': 'Câmera compartilhada',
  'tile.watch': 'Assistir',
  'tile.watchCamera': 'Ver câmera',
  'tile.starting': 'Iniciando…',
  'tile.audio': 'Áudio',
  'tile.cameraMeta': 'Câmera',
  'tile.volume': 'Volume',
  'tile.volumeGroup': 'Volume do áudio compartilhado',
  'tile.streamVolume': 'Volume da transmissão',
  'tile.audioVolume': 'Volume do áudio',
  'tile.muteAudio': 'Silenciar áudio compartilhado',
  'tile.unmuteAudio': 'Reativar áudio compartilhado',
  'tile.enableAudio': 'Ativar áudio compartilhado',
  'tile.focus': 'Destacar esta transmissão',
  'tile.returnToGrid': 'Voltar para a grade',
  'tile.fullscreen': 'Tela cheia',
  'tile.close': 'Fechar',
  'tile.connecting': 'Conectando…',
  'tile.reconnecting': 'Reconectando esta transmissão…',
  'tile.noVideoYet': 'Ainda sem vídeo — tentando de novo…',
  'tile.videoFailed': 'O vídeo não conectou. Tentando de novo…',
  'tile.connectingDirect': 'Conectando diretamente…',
  'tile.needsRelay': 'Sem rota direta — esta rede pode precisar de um relay.',
  'tile.noDirectRoute': 'Sem rota direta para esta pessoa.',

  'settings.kicker': 'FIQUE À VONTADE',
  'settings.title': 'Configurações',
  'settings.close': 'Fechar configurações',
  'settings.you': 'Você',
  'settings.displayName': 'Nome de exibição',
  'settings.sharing': 'Compartilhamento',
  'settings.quality': 'Qualidade da imagem',
  'settings.q720p30': '720p · 30 fps · Mais leve',
  'settings.q720p60': '720p · 60 fps · Equilibrado',
  'settings.q1080p60': '1080p · 60 fps · Mais nítido',
  'settings.optimize': 'Otimizar para',
  'settings.motion': 'Movimento e jogos',
  'settings.detail': 'Texto e detalhes',
  'settings.helpIdle':
    'As preferências de qualidade valem para o próximo compartilhamento. O áudio disponível depende do navegador.',
  'settings.helpSharing': 'Pare de compartilhar para mudar as preferências de captura.',
  'settings.helpUnsupported':
    'Este navegador pode assistir telas compartilhadas. Para compartilhar a sua, abra esta sala em um navegador de computador compatível.',
  'audio.includeSource': 'Incluir áudio da fonte',
  'audio.close': 'Fechar fontes de áudio',
  'settings.audioMoved':
    'Abra Áudio ao lado de Compartilhar tela para adicionar outra fonte de áudio e ajustar a mistura.',
  'settings.camera': 'Câmera',
  'settings.cameraSource': 'Fonte da câmera',
  'settings.cameraDefault': 'Câmera padrão',
  'settings.cameraNumber': 'Câmera {n}',
  'settings.cameraHelp':
    'Sua câmera é compartilhada como uma imagem separada, sem microfone. Ligue-a pelo botão Câmera.',
  'settings.audioSources': 'Fontes de áudio',
  'settings.removeExtra': 'Remover áudio extra',
  'settings.screenAudio': 'Áudio da tela',
  'settings.extraAudio': 'Áudio extra',
  'settings.listening': 'Ouvindo',
  'settings.masterVolume': 'Volume geral de reprodução',
  'settings.presence': 'Sons de presença',
  'settings.presenceHelp': 'Um aviso discreto quando alguém chega ou começa a compartilhar.',
  'settings.appearance': 'Aparência',
  'settings.light': 'Claro',
  'settings.dark': 'Escuro',
  'settings.language': 'Idioma',
  'settings.advanced': 'Conexão e diagnóstico',
  'settings.connMode': 'Modo de conexão',
  'settings.connCloud': 'Cloudflare · Um único envio',
  'settings.connDirect': 'Direta · Um envio por espectador',
  'settings.usage': 'Uso estimado',
  'settings.inviteLink': 'Link do convite',
  'settings.directNote':
    'Salas diretas usam sinalização criptografada por servidores públicos e um relay público quando necessário. Seu envio cresce a cada espectador. Todos precisam usar o mesmo link direto. A disponibilidade não é garantida.',
  'settings.cloudNote':
    'A mídia é retransmitida pela Cloudflare. Um único envio, não importa quantos assistam, e um relay para quem está atrás de NAT restritivo. Conta para o seu limite de banda.',

  'audio.add': 'Adicionar fonte de áudio',
  'audio.change': 'Trocar fonte de áudio',
  'audio.choosing': 'Escolhendo áudio…',
  'audio.listenOnly':
    'Você pode ouvir aqui. Capturas adicionais exigem um navegador de computador compatível.',
  'audio.added': 'Adicionado: {label}',
  'audio.tabOrApp': 'Áudio de aba ou app',
  'audio.chooseAnother': 'Escolha outra aba ou app e ative o áudio dela. Só o som é adicionado.',
  'audio.startFirst':
    'Inicie o compartilhamento com áudio da fonte ativado e adicione outro aplicativo ou aba aqui.',
  'audio.noWholeScreen':
    'Escolha uma aba ou app específico para o áudio adicional, em vez da tela inteira.',
  'audio.noLiveAudio':
    'Essa fonte não forneceu áudio ao vivo. Selecione uma aba ou app com áudio ativado.',

  'saveRoom.kicker': 'SÓ NESTE DISPOSITIVO',
  'saveRoom.title': 'Salvar esta sala',
  'saveRoom.rename': 'Renomear sala salva',
  'saveRoom.name': 'Nome da sala',
  'saveRoom.help':
    'O nome é só para você. Ele fica guardado neste navegador e nunca é enviado para a sala.',
  'saveRoom.save': 'Salvar sala',
  'saveRoom.remove': 'Remover das suas salas',
  'saveRoom.saved': 'Salva como “{name}”.',
  'saveRoom.removed': 'Removida das suas salas.',
  'saveRoom.failed':
    'Este navegador não conseguiu salvar a sala. Verifique se o armazenamento do site está permitido.',

  'log.title': 'Registro de atividade',
  'log.open': 'Abrir registro de atividade',
  'log.close': 'Fechar registro de atividade',
  'log.description': 'Detalhes de conexão para solução de problemas.',

  'notices.label': 'Avisos do site',
  'notices.maintenance': 'Manutenção em andamento',
  'notices.owner': 'Do responsável pelo SimpleShare',
  'notices.dismissMaintenance': 'Dispensar aviso de manutenção',
  'notices.dismissAnnouncement': 'Dispensar comunicado',

  'app.title': 'SimpleShare para Windows',
  'app.text':
    'Compartilhe jogos e apps com captura nativa e só o som do app escolhido, e tenha suas salas a um clique.',
  'app.download': 'Baixar o app para Windows',
  'app.later': 'Agora não',
  'app.dismiss': 'Dispensar a sugestão do app para Windows',

  'budget.idle': 'ocioso',
  'budget.preview': 'Prévia · Sem conexão de rede',
  'budget.direct': 'Sala direta · Sem uso do SFU',
  'budget.askOwner': 'confira com o responsável',
  'budget.unavailable':
    'A proteção de uso está temporariamente indisponível. O compartilhamento está pausado; tente de novo em instantes.',
  'budget.capped':
    'Limite de banda atingido: {used} de {cap} GB usados neste ciclo. Próxima renovação: {reset}. Novas mídias estão pausadas para proteger a conta.',

  'demo.you': 'Você',
  'demo.sampleScreen': 'Alex · Tela de exemplo',
  'demo.illustration': 'Ilustração',
  'demo.art1': 'mesma tela.',
  'demo.art2': 'boa companhia.',
  'demo.art3': 'ILUSTRAÇÃO · PRÉVIA DA SALA',

  'error.capacity':
    'O serviço de salas está no limite. Tente mais tarde ou convide todos com o link de uma sala direta.',
  'error.direct': 'A sinalização direta não conectou. Tente de novo ou crie uma sala Cloudflare.',
  'error.config':
    'Não foi possível carregar a configuração do app. Verifique sua conexão e tente de novo.',
  'error.noService':
    'Esta instalação precisa de um serviço de salas. O responsável pode definir ROOM_API_URL. Você também pode tentar uma sala direta e enviar o novo link a todos.',
  'error.noRealtime': 'O serviço de salas precisa das credenciais do Cloudflare Realtime.',
  'error.full': 'Esta sala já tem 10 pessoas. Peça para alguém sair ou crie uma sala nova.',
  'error.rateLimited': 'Muitas tentativas em pouco tempo. Aguarde um instante e tente de novo.',
  'error.connect': 'Não foi possível conectar. Verifique sua conexão e tente de novo.',
  'error.connectDetail': 'Não foi possível conectar: {detail}',
  'error.interrupted': 'Algo interrompeu a sala. Tente de novo.',

  'toast.stillReconnecting': 'Ainda tentando reconectar…',
  'toast.mediaUnavailable': 'O serviço de mídia está indisponível.',
  'toast.captureFailed': 'Não foi possível começar a compartilhar.',
  'toast.noVideo': 'Nenhuma faixa de vídeo foi capturada.',
  'toast.systemAudioBlocked':
    'O áudio do sistema da tela inteira foi bloqueado para que outros apps não vazem nesta transmissão. Compartilhe a janela do app ou a aba do navegador para ter só aquele áudio.',
  'toast.audioPickWindow':
    'Para ter só aquele áudio, compartilhe a janela do app ou a aba do navegador.',
  'toast.audioUnavailable':
    'Este navegador não forneceu áudio para essa fonte. Chrome e Edge funcionam melhor para áudio de janela ou aba.',
  'toast.captureEnded':
    'A captura de tela terminou. Se o seu jogo mudou o modo de tela cheia, compartilhe o monitor dele.',
  'toast.extraAudioEnded': 'A fonte de áudio adicional terminou. Sua tela continua compartilhada.',
  'toast.shareAudioOn': 'Seu áudio compartilhado está ligado.',
  'toast.shareAudioOff': 'Seu áudio compartilhado está silenciado. A imagem continua ao vivo.',
  'toast.publishTimeout':
    'Sua tela não conectou em 60 segundos. Abra o registro da sala para ver o erro de conexão e tente de novo.',
  'toast.cameraTimeout':
    'Sua câmera não conectou em 60 segundos. Abra o registro da sala para ver os detalhes e tente de novo.',
  'toast.publishFailed': 'Falha ao publicar o vídeo: {reason}',
  'toast.audioPublishFailed': 'O vídeo está ao vivo, mas o áudio compartilhado não foi publicado.',
  'toast.shareFailed':
    'Não foi possível compartilhar sua tela. A captura foi interrompida. Tente de novo.',
  'toast.cameraDenied':
    'O acesso à câmera foi bloqueado. Permita a câmera para este site no navegador e tente de novo.',
  'toast.cameraMissing': 'Nenhuma câmera foi encontrada. Conecte uma e tente de novo.',
  'toast.cameraBusy': 'Sua câmera está sendo usada por outro app. Feche-a lá e tente de novo.',
  'toast.cameraFailed': 'Não foi possível ligar sua câmera. Tente de novo.',
  'toast.cameraEnded': 'Sua câmera parou. Ela pode ter sido desconectada.',
  'toast.watchLimit':
    'Você pode assistir até 3 telas ao mesmo tempo. Feche uma para assistir outra.',
  'toast.watchLimitCamera': 'Você pode ver até 4 câmeras ao mesmo tempo. Feche uma para ver outra.',
  'toast.noFullscreen': 'A tela cheia não está disponível neste navegador.',
  'toast.fullscreenFailed': 'Não foi possível entrar em tela cheia.',
  'toast.noAudioStreams': 'Nenhuma transmissão assistida está compartilhando áudio agora.',
  'toast.streamFailed': '{name} não conectou. Selecione Assistir para tentar de novo.',
  'toast.invalidRoom': 'Esse link de sala não é válido. Cole um novo convite abaixo.',
  'toast.previewInvite': 'Esta é uma prévia. Crie uma sala para convidar sua turma.',
  'toast.inviteCopied': 'Link do convite copiado. Chame sua turma.',
  'toast.copyFallback':
    'Não foi possível copiar automaticamente. Seu convite está selecionado nas configurações; copie por lá.',
  'toast.stopBeforeMode': 'Pare de compartilhar antes de mudar a conexão.',
  'toast.directConnected': 'Sala direta conectada. Convide todos com o link direto desta sala.',
};

const es = {
  'a11y.skip': 'Saltar al contenido',
  'lang.auto': 'Automático',
  'theme.toLight': 'Cambiar al tema claro',
  'theme.toDark': 'Cambiar al tema oscuro',
  'common.cancel': 'Cancelar',
  'common.close': 'Cerrar',
  'common.guest': 'Invitado',
  'common.someone': 'Alguien',

  'nav.main': 'Navegación principal',
  'nav.home': 'Inicio de SimpleShare',
  'nav.how': 'Cómo funciona',

  'home.kicker': 'Un poco más cerca, desde cualquier lugar',
  'home.title': 'Lo bueno es<br />mejor <em>compartido.</em>',
  'home.lede':
    'El juego. La idea. Eso que tienes que mostrar.<br class="desktop-break" /> Abre una sala y trae tu pantalla.',
  'home.create': 'Crear una sala',
  'home.explore': 'Explorar la sala',
  'home.trust': 'Sin cuenta. Sin instalar nada. Solo un enlace.',
  'home.joinLabel': '¿Ya tienes una invitación?',
  'home.joinPlaceholder': 'Pega el enlace de una sala…',
  'home.joinButton': 'Unirse a la sala',
  'home.caption': 'TU PANTALLA. SU PRIMERA FILA.',
  'home.illustration': 'Ilustración de una sala con pantalla compartida',
  'home.illustrationTime': 'Viernes por la noche',
  'home.screenPreview': 'VISTA PREVIA',
  'home.artType': 'misma pantalla.<br /><em>buena compañía.</em>',
  'home.artCredit': 'UNA ILUSTRACIÓN DE SIMPLESHARE',
  'home.everyone': 'Ya llegaron todos.',
  'home.visualNote': 'Una sala para lo que<br />más te guste.',
  'home.phoneNote':
    '<strong>¿Miras desde el teléfono? Adelante.</strong><br />La captura de pantalla depende del navegador. Para compartir, una computadora funciona mejor.',
  'home.takeLook': 'Echar un vistazo',
  'home.footer': 'SimpleShare. Una pantalla, un enlace, tu gente.',
  'home.openSource': 'Código abierto',

  'how.kicker': 'Menos configuración. Más juntos.',
  'how.title': 'Tres pasos.<br />Y ya estás.',
  'how.step1Title': 'Haz un pequeño espacio.',
  'how.step1Text': 'Crea una sala en tu navegador. Es tuya mientras estén juntos.',
  'how.step2Title': 'Envía el enlace.',
  'how.step2Text': 'Trae hasta 10 personas. Cualquiera con la invitación puede unirse y compartir.',
  'how.step3Title': 'Muestra tu mundo.',
  'how.step3Text': 'Elige una pantalla, ventana, pestaña o tu cámara. Tus amigos eligen qué ver.',

  'saved.kicker': 'Guardadas en este dispositivo',
  'saved.title': 'Tus salas',
  'saved.note': 'Los nombres guardados se quedan en este navegador. Nadie más los ve.',
  'saved.direct': 'Sala directa',
  'saved.opened': 'abierta {when}',
  'saved.remove': 'Quitar',
  'saved.confirmRemove': '¿Quitar?',
  'saved.renameNamed': 'Renombrar {name}',
  'saved.removeNamed': 'Quitar {name}',

  'join.format': 'Pega el enlace completo de una sala o un código de sala válido.',
  'join.protocol': 'Usa un enlace de sala http o https.',
  'join.room': 'Ese enlace no contiene una sala válida. Copia la invitación desde SimpleShare.',

  'room.label': 'SALA SOLO CON ENLACE',
  'room.directLabel': 'SALA DIRECTA',
  'room.savedLabel': 'SALA GUARDADA',
  'room.savedDirectLabel': 'SALA DIRECTA GUARDADA',
  'room.sampleLabel': 'SALA DE EJEMPLO',
  'room.code': 'Sala {start} · {end}',
  'room.previewTitle': 'La sala de demostración',
  'room.previewDocTitle': 'Vista previa de la sala · SimpleShare',
  'room.invite': 'Invitar gente',
  'room.openSettings': 'Abrir ajustes',
  'room.previewBanner':
    'Esta es una vista previa con contenido de ejemplo. Crea una sala para compartir con tu gente.',
  'room.sharedScreens': 'Pantallas compartidas',
  'room.sharedScreensHeading': 'Pantallas compartidas',
  'room.errorTitle': 'No se pudo conectar a esta sala',
  'room.retry': 'Intentar de nuevo',
  'room.tryDirect': 'Probar conexión directa',
  'room.emptyKicker': 'ESTÁS EN BUENA COMPAÑÍA',
  'room.emptyTitle': 'Un pequeño espacio para compartir.',
  'room.emptyText': 'Elige una pantalla o invita a tu gente.<br />Lo mejor es lo que traes.',
  'room.emptyTitleWatch': 'Tu primera fila está lista.',
  'room.emptyTextWatch':
    'Invita a alguien a compartir una pantalla. Puedes mirar aquí y compartir desde un navegador de computadora compatible.',
  'room.copyInvite': 'Copiar enlace de invitación',
  'room.otherScreens': 'Otras pantallas compartidas',
  'room.previous': 'Anterior',
  'room.next': 'Siguiente',
  'room.previousScreens': 'Pantallas anteriores',
  'room.nextScreens': 'Pantallas siguientes',
  'room.hintEmpty': 'Una primera fila para todos.',
  'room.hintScreens': 'Elige una pantalla. Ponte cómodo.',

  'people.label': 'Personas en esta sala',
  'people.title': 'Tu gente',
  'people.show': 'Mostrar personas',
  'people.hide': 'Ocultar personas',
  'people.description': 'Cualquiera con el enlace puede unirse.',
  'people.inviteTip': 'La buena compañía empieza<br />con una simple invitación.',
  'people.copyLink': 'Copiar enlace',
  'people.you': '{name} (tú)',
  'people.sharing': 'Compartiendo pantalla',
  'people.camera': 'Cámara encendida',
  'people.both': 'Pantalla y cámara',
  'people.watching': 'Aquí para mirar',
  'people.live': 'EN VIVO',

  'dock.label': 'Controles de la sala',
  'dock.yourName': 'Tu nombre',
  'dock.camera': 'Cámara',
  'dock.cameraOn': 'Cámara encendida',
  'dock.cameraStart': 'Compartir tu cámara',
  'dock.cameraStop': 'Apagar tu cámara',
  'dock.cameraUnsupported': 'Este navegador no puede compartir una cámara aquí.',
  'dock.cameraServiceOld':
    'Compartir la cámara requiere el servicio de salas actualizado. Pide al responsable que publique el nuevo Worker.',
  'dock.audio': 'Audio',
  'dock.audioIncluded': 'El audio de la fuente se incluirá cuando compartas',
  'dock.audioExcluded': 'El audio de la fuente está apagado para tu próxima transmisión',
  'dock.audioLive': 'Tu audio compartido está encendido. Selecciona para silenciarlo.',
  'dock.audioMuted': 'Tu audio compartido está silenciado. Selecciona para reactivarlo.',
  'dock.audioUnavailable':
    'El audio estaba apagado cuando empezaste. Detén y vuelve a compartir para incluirlo.',
  'dock.share': 'Compartir pantalla',
  'dock.stop': 'Dejar de compartir',
  'dock.leave': 'Salir de la sala',
  'dock.shareTitle': 'Elige una pantalla, ventana o pestaña',
  'dock.shareUnsupported':
    'Este navegador puede ver pantallas. Usa un navegador de computadora para compartir.',
  'dock.hint': 'Tu pantalla sigue siendo tuya hasta que compartas.',
  'dock.hintWatchOnly': 'Mira aquí. Comparte desde un navegador de computadora compatible.',
  'dock.muteAll': 'Silenciar todo el audio compartido',
  'dock.unmuteAll': 'Reactivar el audio compartido',

  'self.inRoom': 'Tú · En la sala',
  'self.sharing': 'Tú · Compartiendo pantalla',
  'self.camera': 'Tú · Cámara encendida',
  'self.sharingBoth': 'Tú · Pantalla y cámara',

  'status.connecting': 'Conectando…',
  'status.connected': 'Conectado',
  'status.sharing': 'Compartiendo',
  'status.publishing': 'Publicando',
  'status.localPreview': 'Vista previa local',
  'status.preview': 'Vista previa',
  'status.reconnecting': 'Reconectando',
  'status.reconnectingMedia': 'Reconectando medios',
  'status.mediaUnavailable': 'Medios no disponibles',
  'status.notConnected': 'Sin conectar',
  'status.offline': 'Sin conexión',
  'status.connectedP2P': 'Conectado · P2P',
  'status.sharingP2P': 'Compartiendo · P2P',
  'status.reconnectingP2P': 'Reconectando · P2P',
  'status.p2pOffline': 'P2P sin conexión',

  'tile.you': '{name} (tú)',
  'tile.yourCamera': '{name} (tú) · Cámara',
  'tile.camera': '{name} · Cámara',
  'tile.isLive': '{name} está en vivo',
  'tile.cameraLive': 'La cámara de {name} está encendida',
  'tile.ariaScreen': 'Pantalla de {name}',
  'tile.ariaCamera': 'Cámara de {name}',
  'tile.videoScreen': 'Pantalla compartida',
  'tile.videoCamera': 'Cámara compartida',
  'tile.watch': 'Ver transmisión',
  'tile.watchCamera': 'Ver cámara',
  'tile.starting': 'Iniciando…',
  'tile.audio': 'Audio',
  'tile.cameraMeta': 'Cámara',
  'tile.volume': 'Volumen',
  'tile.volumeGroup': 'Volumen del audio compartido',
  'tile.streamVolume': 'Volumen de la transmisión',
  'tile.audioVolume': 'Volumen del audio',
  'tile.muteAudio': 'Silenciar audio compartido',
  'tile.unmuteAudio': 'Reactivar audio compartido',
  'tile.enableAudio': 'Activar audio compartido',
  'tile.focus': 'Destacar esta transmisión',
  'tile.returnToGrid': 'Volver a la cuadrícula',
  'tile.fullscreen': 'Pantalla completa',
  'tile.close': 'Cerrar',
  'tile.connecting': 'Conectando…',
  'tile.reconnecting': 'Reconectando esta transmisión…',
  'tile.noVideoYet': 'Aún no hay video — reintentando…',
  'tile.videoFailed': 'El video no se conectó. Reintentando…',
  'tile.connectingDirect': 'Conectando directamente…',
  'tile.needsRelay': 'No hay ruta directa — esta red puede necesitar un relay.',
  'tile.noDirectRoute': 'No hay ruta directa hacia esta persona.',

  'settings.kicker': 'PONTE CÓMODO',
  'settings.title': 'Ajustes',
  'settings.close': 'Cerrar ajustes',
  'settings.you': 'Tú',
  'settings.displayName': 'Nombre visible',
  'settings.sharing': 'Compartir',
  'settings.quality': 'Calidad de imagen',
  'settings.q720p30': '720p · 30 fps · Más ligera',
  'settings.q720p60': '720p · 60 fps · Equilibrada',
  'settings.q1080p60': '1080p · 60 fps · Más nítida',
  'settings.optimize': 'Optimizar para',
  'settings.motion': 'Movimiento y juegos',
  'settings.detail': 'Texto y detalle',
  'settings.helpIdle':
    'Las preferencias de calidad se aplican a la próxima transmisión. El audio disponible depende de tu navegador.',
  'settings.helpSharing': 'Deja de compartir para cambiar las preferencias de captura.',
  'settings.helpUnsupported':
    'Este navegador puede ver pantallas compartidas. Para compartir la tuya, abre esta sala en un navegador de computadora compatible.',
  'audio.includeSource': 'Incluir audio de la fuente',
  'audio.close': 'Cerrar fuentes de audio',
  'settings.audioMoved':
    'Abre Audio junto a Compartir pantalla para agregar otra fuente de audio y ajustar la mezcla.',
  'settings.camera': 'Cámara',
  'settings.cameraSource': 'Fuente de la cámara',
  'settings.cameraDefault': 'Cámara predeterminada',
  'settings.cameraNumber': 'Cámara {n}',
  'settings.cameraHelp':
    'Tu cámara se comparte como una imagen aparte, sin micrófono. Enciéndela con el botón Cámara.',
  'settings.audioSources': 'Fuentes de audio',
  'settings.removeExtra': 'Quitar audio extra',
  'settings.screenAudio': 'Audio de la pantalla',
  'settings.extraAudio': 'Audio extra',
  'settings.listening': 'Escuchar',
  'settings.masterVolume': 'Volumen general de reproducción',
  'settings.presence': 'Sonidos de presencia',
  'settings.presenceHelp': 'Un aviso discreto cuando alguien llega o empieza a compartir.',
  'settings.appearance': 'Apariencia',
  'settings.light': 'Claro',
  'settings.dark': 'Oscuro',
  'settings.language': 'Idioma',
  'settings.advanced': 'Conexión y diagnóstico',
  'settings.connMode': 'Modo de conexión',
  'settings.connCloud': 'Cloudflare · Una sola subida',
  'settings.connDirect': 'Directa · Una subida por espectador',
  'settings.usage': 'Uso estimado',
  'settings.inviteLink': 'Enlace de invitación',
  'settings.directNote':
    'Las salas directas usan señalización cifrada a través de servidores públicos y un relay público cuando hace falta. Tu subida crece con cada espectador. Todos deben usar el mismo enlace directo. La disponibilidad no está garantizada.',
  'settings.cloudNote':
    'Cloudflare retransmite los medios. Una sola subida sin importar cuántos miren, y un relay para quienes están detrás de NAT estrictos. Cuenta para tu límite de ancho de banda.',

  'audio.add': 'Agregar fuente de audio',
  'audio.change': 'Cambiar fuente de audio',
  'audio.choosing': 'Eligiendo audio…',
  'audio.listenOnly':
    'Puedes escuchar aquí. Las capturas adicionales requieren un navegador de computadora compatible.',
  'audio.added': 'Agregado: {label}',
  'audio.tabOrApp': 'Audio de pestaña o app',
  'audio.chooseAnother': 'Elige otra pestaña o app y activa su audio. Solo se agrega su sonido.',
  'audio.startFirst':
    'Empieza a compartir con audio de la fuente activado y agrega otra app o pestaña aquí.',
  'audio.noWholeScreen':
    'Elige una pestaña o app específica para el audio adicional, en lugar de toda la pantalla.',
  'audio.noLiveAudio':
    'Esa fuente no entregó audio en vivo. Selecciona una pestaña o app con el audio activado.',

  'saveRoom.kicker': 'SOLO EN ESTE DISPOSITIVO',
  'saveRoom.title': 'Guardar esta sala',
  'saveRoom.rename': 'Renombrar sala guardada',
  'saveRoom.name': 'Nombre de la sala',
  'saveRoom.help':
    'El nombre es solo para ti. Se guarda en este navegador y nunca se envía a la sala.',
  'saveRoom.save': 'Guardar sala',
  'saveRoom.remove': 'Quitar de tus salas',
  'saveRoom.saved': 'Guardada como “{name}”.',
  'saveRoom.removed': 'Quitada de tus salas.',
  'saveRoom.failed':
    'Este navegador no pudo guardar la sala. Revisa que el almacenamiento del sitio esté permitido.',

  'log.title': 'Registro de actividad',
  'log.open': 'Abrir registro de actividad',
  'log.close': 'Cerrar registro de actividad',
  'log.description': 'Detalles de conexión para resolver problemas.',

  'notices.label': 'Avisos del sitio',
  'notices.maintenance': 'Mantenimiento en curso',
  'notices.owner': 'Del responsable de SimpleShare',
  'notices.dismissMaintenance': 'Descartar aviso de mantenimiento',
  'notices.dismissAnnouncement': 'Descartar anuncio',

  'app.title': 'SimpleShare para Windows',
  'app.text':
    'Comparte juegos y apps con captura nativa y solo el sonido de la app elegida, y ten tus salas a un clic.',
  'app.download': 'Descargar la app para Windows',
  'app.later': 'Ahora no',
  'app.dismiss': 'Descartar la sugerencia de la app para Windows',

  'budget.idle': 'inactivo',
  'budget.preview': 'Vista previa · Sin conexión de red',
  'budget.direct': 'Sala directa · Sin uso del SFU',
  'budget.askOwner': 'consulta con el responsable',
  'budget.unavailable':
    'La protección de uso no está disponible por ahora. Compartir está en pausa; inténtalo de nuevo en un momento.',
  'budget.capped':
    'Se alcanzó el límite de ancho de banda: {used} de {cap} GB usados en este ciclo. Próximo reinicio: {reset}. Los nuevos medios están en pausa para proteger la cuenta.',

  'demo.you': 'Tú',
  'demo.sampleScreen': 'Alex · Pantalla de ejemplo',
  'demo.illustration': 'Ilustración',
  'demo.art1': 'misma pantalla.',
  'demo.art2': 'buena compañía.',
  'demo.art3': 'ILUSTRACIÓN · VISTA PREVIA DE LA SALA',

  'error.capacity':
    'El servicio de salas está al límite. Inténtalo más tarde o invita a todos con el enlace de una sala directa.',
  'error.direct':
    'La señalización directa no se conectó. Inténtalo de nuevo o crea una sala de Cloudflare.',
  'error.config':
    'No se pudo cargar la configuración de la app. Revisa tu conexión e inténtalo de nuevo.',
  'error.noService':
    'Esta instalación necesita un servicio de salas. El responsable puede definir ROOM_API_URL. También puedes probar una sala directa y enviar el nuevo enlace a todos.',
  'error.noRealtime': 'El servicio de salas necesita las credenciales de Cloudflare Realtime.',
  'error.full': 'Esta sala ya tiene 10 personas. Pide a alguien que salga o crea una sala nueva.',
  'error.rateLimited':
    'Demasiados intentos en poco tiempo. Espera un momento e inténtalo de nuevo.',
  'error.connect': 'No se pudo conectar. Revisa tu conexión e inténtalo de nuevo.',
  'error.connectDetail': 'No se pudo conectar: {detail}',
  'error.interrupted': 'Algo interrumpió la sala. Inténtalo de nuevo.',

  'toast.stillReconnecting': 'Seguimos intentando reconectar…',
  'toast.mediaUnavailable': 'El servicio de medios no está disponible.',
  'toast.captureFailed': 'No se pudo empezar a compartir.',
  'toast.noVideo': 'No se capturó ninguna pista de video.',
  'toast.systemAudioBlocked':
    'Se bloqueó el audio del sistema de la pantalla completa para que otras apps no se filtren en esta transmisión. Comparte la ventana de la app o la pestaña del navegador para tener solo ese audio.',
  'toast.audioPickWindow':
    'Para tener solo ese audio, comparte la ventana de la app o la pestaña del navegador.',
  'toast.audioUnavailable':
    'Este navegador no entregó audio para esa fuente. Chrome y Edge funcionan mejor para audio de ventana o pestaña.',
  'toast.captureEnded':
    'La captura de pantalla terminó. Si tu juego cambió el modo de pantalla completa, comparte su monitor.',
  'toast.extraAudioEnded':
    'La fuente de audio adicional terminó. Tu pantalla se sigue compartiendo.',
  'toast.shareAudioOn': 'Tu audio compartido está encendido.',
  'toast.shareAudioOff': 'Tu audio compartido está silenciado. La imagen sigue en vivo.',
  'toast.publishTimeout':
    'Tu pantalla no se conectó en 60 segundos. Abre el registro de la sala para ver el error de conexión e inténtalo de nuevo.',
  'toast.cameraTimeout':
    'Tu cámara no se conectó en 60 segundos. Abre el registro de la sala para ver los detalles e inténtalo de nuevo.',
  'toast.publishFailed': 'No se pudo publicar el video: {reason}',
  'toast.audioPublishFailed': 'El video está en vivo, pero el audio compartido no se publicó.',
  'toast.shareFailed':
    'No se pudo compartir tu pantalla. La captura se detuvo. Inténtalo de nuevo.',
  'toast.cameraDenied':
    'Se bloqueó el acceso a la cámara. Permite la cámara para este sitio en tu navegador e inténtalo de nuevo.',
  'toast.cameraMissing': 'No se encontró ninguna cámara. Conecta una e inténtalo de nuevo.',
  'toast.cameraBusy': 'Otra app está usando tu cámara. Ciérrala allí e inténtalo de nuevo.',
  'toast.cameraFailed': 'No se pudo encender tu cámara. Inténtalo de nuevo.',
  'toast.cameraEnded': 'Tu cámara se detuvo. Puede que se haya desconectado.',
  'toast.watchLimit': 'Puedes ver hasta 3 pantallas a la vez. Cierra una para ver otra.',
  'toast.watchLimitCamera': 'Puedes ver hasta 4 cámaras a la vez. Cierra una para ver otra.',
  'toast.noFullscreen': 'La pantalla completa no está disponible en este navegador.',
  'toast.fullscreenFailed': 'No se pudo entrar en pantalla completa.',
  'toast.noAudioStreams': 'Ninguna transmisión que miras está compartiendo audio ahora.',
  'toast.streamFailed': '{name} no se pudo conectar. Selecciona Ver para reintentar.',
  'toast.invalidRoom': 'Ese enlace de sala no es válido. Pega una invitación nueva abajo.',
  'toast.previewInvite': 'Esta es una vista previa. Crea una sala para invitar a tu gente.',
  'toast.inviteCopied': 'Enlace de invitación copiado. Trae a tu gente.',
  'toast.copyFallback':
    'No se pudo copiar automáticamente. Tu invitación está seleccionada en los ajustes; cópiala allí.',
  'toast.stopBeforeMode': 'Deja de compartir antes de cambiar la conexión.',
  'toast.directConnected':
    'Sala directa conectada. Invita a todos con el enlace directo de esta sala.',
};

export const MESSAGES = { en, 'pt-BR': ptBR, es };
export const LANGUAGES = ['en', 'pt-BR', 'es'];
const PREFERENCE_KEY = 'simpleshare-lang';
const listeners = new Set();
let storageRef = null;
let preference = 'auto';
let language = 'en';

export function resolveLanguage(
  pref,
  candidates = [...(globalThis.navigator?.languages || []), globalThis.navigator?.language],
) {
  if (LANGUAGES.includes(pref)) return pref;
  const list = candidates.filter(Boolean);
  for (const raw of list) {
    const tag = String(raw).toLowerCase();
    if (tag.startsWith('pt')) return 'pt-BR';
    if (tag.startsWith('es')) return 'es';
    if (tag.startsWith('en')) return 'en';
  }
  return 'en';
}

export function t(key, params) {
  const table = MESSAGES[language] || en;
  let text = Object.hasOwn(table, key) ? table[key] : Object.hasOwn(en, key) ? en[key] : key;
  if (params)
    text = text.replace(/\{(\w+)\}/g, (match, name) =>
      Object.hasOwn(params, name) ? String(params[name]) : match,
    );
  return text;
}

export const currentLanguage = () => language;
export const languagePreference = () => preference;

export function applyTranslations(root = document) {
  document.documentElement.lang = language;
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of root.querySelectorAll('[data-i18n-html]')) {
    const key = el.dataset.i18nHtml;
    // Only markup authored in this module is ever assigned here.
    if (Object.hasOwn(en, key)) el.innerHTML = t(key);
  }
  for (const el of root.querySelectorAll('[data-i18n-attr]'))
    for (const pair of el.dataset.i18nAttr.split(';')) {
      const [attr, key] = pair.split('=').map((part) => part.trim());
      if (attr && key) el.setAttribute(attr, t(key));
    }
  for (const select of root.querySelectorAll('#languageSelect, #homeLanguage'))
    select.value = preference;
}

export function setLanguagePreference(next, { persist = true } = {}) {
  preference = next === 'auto' || LANGUAGES.includes(next) ? next : 'auto';
  if (persist) storageRef?.set(PREFERENCE_KEY, preference);
  const resolved = resolveLanguage(preference);
  const changed = resolved !== language;
  language = resolved;
  for (const select of document.querySelectorAll('#languageSelect, #homeLanguage'))
    select.value = preference;
  if (changed) for (const listener of listeners) listener(language);
  else document.documentElement.lang = language;
}

export function onLanguageChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function relativeTime(timestamp) {
  const seconds = Math.round((timestamp - Date.now()) / 1000);
  const units = [
    ['year', 31_536_000],
    ['month', 2_592_000],
    ['week', 604_800],
    ['day', 86_400],
    ['hour', 3_600],
    ['minute', 60],
  ];
  try {
    const format = new Intl.RelativeTimeFormat(language, { numeric: 'auto' });
    for (const [unit, size] of units)
      if (Math.abs(seconds) >= size) return format.format(Math.round(seconds / size), unit);
    return format.format(0, 'minute');
  } catch {
    return new Date(timestamp).toLocaleDateString();
  }
}

export function setupI18n(storage) {
  storageRef = storage;
  const saved = storage.get(PREFERENCE_KEY);
  preference = saved === 'auto' || LANGUAGES.includes(saved) ? saved : 'auto';
  language = resolveLanguage(preference);
  document.documentElement.lang = language;
  for (const select of document.querySelectorAll('#languageSelect, #homeLanguage')) {
    select.value = preference;
    select.addEventListener('change', (event) => setLanguagePreference(event.target.value));
  }
  // Follow operating-system language changes while the preference is automatic.
  globalThis.addEventListener?.('languagechange', () => {
    if (preference === 'auto') setLanguagePreference('auto', { persist: false });
  });
  // The desktop client relays a language chosen in its own preferences.
  globalThis.__ssApplyLanguage = (value) => setLanguagePreference(String(value || 'auto'));
}
