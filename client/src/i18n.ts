// UI strings (German / English).
import type { L10n } from '../../shared/types';
import type { Lang } from './settings';

const S = {
  play: ['Spielen', 'Play'],
  story: ['Story', 'Story'], storySub: ['Baue dein Restaurant auf', 'Build your restaurant'],
  multiplayer: ['Online', 'Online'], multiplayerSub: ['Mit Freunden kochen', 'Cook with friends'],
  fun: ['Spaß-Modus', 'Fun mode'], funSub: ['Chaos, Minispiele, Freies Kochen', 'Chaos, minigames, free cooking'],
  wardrobe: ['Garderobe', 'Wardrobe'], restaurant: ['Restaurant', 'Restaurant'], friends: ['Freunde', 'Friends'],
  settings: ['Einstellungen', 'Settings'], profile: ['Profil', 'Profile'], credits: ['Credits', 'Credits'],
  back: ['Zurück', 'Back'], close: ['Schließen', 'Close'], save: ['Speichern', 'Save'], cancel: ['Abbrechen', 'Cancel'], ok: ['OK', 'OK'],
  confirm: ['Bestätigen', 'Confirm'], yes: ['Ja', 'Yes'], no: ['Nein', 'No'], loading: ['Lädt …', 'Loading …'],
  start: ['Los geht’s!', 'Let’s cook!'], retry: ['Nochmal', 'Retry'], next: ['Weiter', 'Next'], continue: ['Weiter', 'Continue'],
  quit: ['Beenden', 'Quit'], resume: ['Fortsetzen', 'Resume'], pause: ['Pause', 'Paused'], menu: ['Hauptmenü', 'Main menu'],
  level: ['Level', 'Level'], coins: ['Münzen', 'Coins'], spoons: ['Goldlöffel', 'Golden spoons'], xp: ['EP', 'XP'],
  // tutorial
  tutorial: ['Tutorial', 'Tutorial'], tutSkip: ['Überspringen', 'Skip'], tutNext: ['Verstanden!', 'Got it!'], tutMouse: ['Umschauen', 'Look around'],
  tut_move: ['Lauf los!', 'Get moving!'], tut_move_d: ['Lauf mit WASD durch deine Küche. Die Maus bestimmt, wohin dein Koch schaut.', 'Walk with WASD. The mouse sets where your chef looks.'],
  tut_grab: ['Zutat holen', 'Grab an ingredient'], tut_grab_d: ['Geh zur Kiste mit dem Pfeil und nimm eine Zutat.', 'Walk to the crate with the arrow and take an ingredient.'],
  tut_board: ['Aufs Brett legen', 'Onto the board'], tut_board_d: ['Leg die Zutat auf ein Schneidebrett.', 'Put the ingredient on a cutting board.'],
  tut_chop: ['Schnippeln!', 'Chop it!'], tut_chop_d: ['Die Kamera fährt ran: Maus hoch und runter bewegen schneidet.', 'The camera moves in: move the mouse up and down to cut.'],
  tut_cook: ['Ab in Topf oder Teller', 'Pot or plate'], tut_cook_d: ['Suppe: 3 Stück in den Topf. Salat: alles auf einen Teller.', 'Soup: 3 pieces into the pot. Salad: everything on a plate.'],
  tut_stir: ['Umrühren!', 'Stir it!'], tut_stir_d: ['Kreise mit der Maus. Die blaue Leiste zeigt die Hitze – volle Leiste kocht doppelt so schnell und brennt nicht an.', 'Circle the mouse. The blue bar is the heat – a full bar cooks twice as fast and won’t burn.'],
  tut_serve: ['Servieren', 'Serve'], tut_serve_d: ['Teller nehmen, Essen drauf, ab zur Ausgabe. Über jedem Gast steht, was er bestellt hat.', 'Take a plate, put the food on it, bring it to the pass. Every guest shows their order above their head.'],
  tut_extras: ['Profi-Tricks', 'Pro tricks'], tut_extras_d: ['Werfen (halten = weiter), Fallenlassen, Sprinten und Jubeln. Vom Boden kann man alles wieder aufheben – gibt aber weniger Sterne.', 'Throw (hold = further), drop, dash and cheer. Everything can be picked up from the floor – for fewer stars.'],
  tut_done: ['Du bist bereit, Chef!', 'You’re ready, chef!'], tut_done_d: ['Jetzt zählt jede Sekunde. Viel Spaß!', 'Now every second counts. Have fun!'],
  tutTouchMove: ['Links ziehen = laufen', 'Drag left side = walk'], tutTouchChop: ['Am Brett hoch und runter wischen', 'Swipe up and down on the board'],
  tutTouchStir: ['Am Topf im Kreis wischen', 'Swipe in circles on the pot'], tutTouchThrow: ['Vom Koch weg ziehen = werfen', 'Drag away from the chef = throw'],
  tutTouchTap: ['Tippe auf die Station mit dem Pfeil', 'Tap the station with the arrow'],
  tutorialSub: ['Lerne alles Schritt für Schritt', 'Learn everything step by step'],
  // auth
  welcome:['Willkommen in der Küche!', 'Welcome to the kitchen!'],
  authSub: ['Melde dich an, um deinen Fortschritt überall zu speichern – oder leg direkt als Gast los.', 'Sign in to keep your progress everywhere – or jump right in as a guest.'],
  feedbackTitle: ['Bug melden', 'Report a bug'],
  feedbackSub: ['Etwas kaputt, nervig oder eine Idee? Schreib es auf – das Goofy-Studio liest alles.', 'Something broken, annoying or an idea? Write it down – Goofy Studio reads everything.'],
  fb_bug: ['Bug', 'Bug'], fb_idea: ['Idee', 'Idea'], fb_unhappy: ['Gefällt mir nicht', "Don't like it"], fb_praise: ['Lob', 'Praise'],
  fbPh_bug: ['Was ist passiert? Was hast du gerade gemacht?', 'What happened? What were you doing?'],
  fbPh_idea: ['Was würde das Spiel besser machen?', 'What would make the game better?'],
  fbPh_unhappy: ['Was stört dich?', 'What bothers you?'], fbPh_praise: ['Was gefällt dir besonders?', 'What do you like most?'],
  feedbackShot: ['Bild vom Spiel mitschicken', 'Attach a picture of the game'],
  feedbackSend: ['Absenden', 'Send'], feedbackThanks: ['Danke! Deine Meldung ist angekommen.', 'Thanks! Your report was received.'],
  err_feedback_short: ['Schreib bitte ein paar Worte dazu.', 'Please write a few words.'], err_bad_kind: ['Bitte wähle eine Art aus.', 'Please pick a type.'],
  rotateTitle: ['Dreh dein Handy quer', 'Turn your phone sideways'],
  rotateSub: ['Goofy Kitchen wird im Querformat gespielt. Ist die Bildschirmdrehung gesperrt, schalte sie kurz ein.', 'Goofy Kitchen is played in landscape. If screen rotation is locked, unlock it.'],
  askPlayed: ['Hast du schon mal Goofy Kitchen gespielt?', 'Played Goofy Kitchen before?'],
  askSub: ['Verbinde dein Goofy-Kitchen-Konto – dann hast du auf PC und Handy denselben Fortschritt.', 'Connect your Goofy Kitchen account to keep the same progress on PC and phone.'],
  connectAccount: ['Mit Goofy-Kitchen-Konto verbinden', 'Connect Goofy Kitchen account'],
  justPlay: ['Nein, einfach losspielen', 'No, just play'],
  laterInSettings: ['Ein Konto kannst du jederzeit in den Einstellungen erstellen.', 'You can create an account any time in the settings.'],
  deviceOnly: ['Dein Fortschritt ist bisher nur auf diesem Gerät gespeichert. Erstelle ein Konto, dann spielst du überall weiter – auf PC und Handy.', 'Your progress is only saved on this device so far. Create an account to keep playing everywhere – on PC and phone.'],
  haveAccount: ['Ich habe schon ein Konto', 'I already have an account'], noAccountYet: ['Neues Konto erstellen', 'Create a new account'],
  loginReplaces: ['Beim Anmelden wechselst du zu deinem bestehenden Konto. Der Fortschritt auf diesem Gerät wird dabei nicht übernommen.', 'Signing in switches to your existing account. Progress on this device is not carried over.'],
  guest: ['Als Gast spielen', 'Play as guest'], login: ['Anmelden', 'Sign in'], register: ['Konto erstellen', 'Create account'],
  google: ['Mit Google anmelden', 'Sign in with Google'], googleSkin: ['Exklusiver Sternen-Skin für Google-Konten!', 'Exclusive star skin for Google accounts!'],
  googleOff: ['Google-Login ist auf diesem Server noch nicht eingerichtet (GOOGLE_CLIENT_ID fehlt).', 'Google login is not configured on this server yet (GOOGLE_CLIENT_ID missing).'],
  email: ['E-Mail', 'Email'], emailOrName: ['E-Mail oder Benutzername', 'Email or username'], password: ['Passwort', 'Password'], username: ['Benutzername', 'Username'],
  pwHint: ['Mindestens 8 Zeichen', 'At least 8 characters'], noAccount: ['Noch kein Konto?', 'No account yet?'],
  or: ['oder', 'or'], logout: ['Abmelden', 'Sign out'], linkAccount: ['Konto erstellen & Fortschritt sichern', 'Create account & keep progress'],
  guestNote: ['Du spielst als Gast. Erstelle ein Konto, damit dein Fortschritt nicht verloren geht.', 'You are playing as a guest. Create an account so your progress is never lost.'],
  linked: ['Konto verknüpft – dein Fortschritt ist gesichert!', 'Account linked – your progress is safe!'],
  // errors
  err_bad_email: ['Ungültige E-Mail-Adresse.', 'Invalid email address.'], err_weak_password: ['Passwort zu kurz (min. 8 Zeichen).', 'Password too short (min. 8 characters).'],
  err_bad_username: ['Benutzername: 3–16 Zeichen, Buchstaben, Zahlen, _ oder -.', 'Username: 3–16 characters, letters, digits, _ or -.'],
  err_email_taken: ['Diese E-Mail ist schon registriert.', 'This email is already registered.'], err_username_taken: ['Benutzername ist schon vergeben.', 'Username already taken.'],
  err_wrong_credentials: ['E-Mail/Name oder Passwort falsch.', 'Wrong email/username or password.'], err_too_many_attempts: ['Zu viele Versuche. Bitte warte kurz.', 'Too many attempts. Please wait a bit.'],
  err_google_not_configured: ['Google-Login ist auf diesem Server nicht eingerichtet.', 'Google login is not configured on this server.'],
  err_google_invalid: ['Google-Anmeldung fehlgeschlagen.', 'Google sign-in failed.'], err_network: ['Keine Verbindung zum Server.', 'Cannot reach the server.'],
  err_not_enough_coins: ['Nicht genug Münzen.', 'Not enough coins.'], err_not_enough_spoons: ['Nicht genug Goldlöffel.', 'Not enough golden spoons.'],
  err_lobby_not_found: ['Lobby nicht gefunden.', 'Lobby not found.'], err_lobby_full: ['Die Lobby ist voll.', 'The lobby is full.'], err_lobby_in_game: ['Dort läuft gerade ein Spiel.', 'A game is running there.'],
  err_not_ready: ['Noch nicht alle sind bereit.', 'Not everyone is ready yet.'], err_not_friends: ['Ihr seid keine Freunde.', 'You are not friends.'], err_offline: ['Spieler ist offline.', 'Player is offline.'],
  err_no_user: ['Spieler nicht gefunden.', 'Player not found.'], err_blocked: ['Nicht möglich.', 'Not possible.'], err_bad_restaurant_name: ['Name: 2–28 Zeichen.', 'Name: 2–28 characters.'],
  err_unknown: ['Etwas ist schiefgelaufen.', 'Something went wrong.'], err_not_owned: ['Noch nicht freigeschaltet.', 'Not unlocked yet.'],
  err_already_friends: ['Ihr seid schon befreundet.', 'You are already friends.'], err_self: ['Das bist du selbst :)', 'That is you :)'],
  // story
  chapter: ['Kapitel', 'Chapter'], boss: ['Boss', 'Boss'], locked: ['Gesperrt', 'Locked'], best: ['Bestwert', 'Best'],
  ch1: ['Der kleine Imbiss', 'The little snack bar'], ch2: ['Burger-Wahnsinn', 'Burger madness'], ch3: ['Die große Feier', 'The big celebration'],
  recipesHere: ['Rezepte', 'Recipes'], goal: ['Ziel', 'Goal'], starsNeed: ['Punkte für Sterne', 'Points for stars'], duration: ['Dauer', 'Duration'],
  needStars: ['Hol mehr Sterne im vorherigen Level, um dieses freizuschalten.', 'Get more stars in the previous level to unlock this one.'],
  // game hud
  score: ['Punkte', 'Score'], time: ['Zeit', 'Time'], combo: ['Combo', 'Combo'], orders: ['Bestellungen', 'Orders'],
  ready: ['Bereit?', 'Ready?'], go: ['LOS!', 'GO!'], timeUp: ['Zeit um!', 'Time’s up!'], last30: ['Noch 30 Sekunden!', '30 seconds left!'],
  hintPick: ['Aufnehmen', 'Pick up'], hintPlace: ['Ablegen', 'Put down'], hintChop: ['Schneiden', 'Chop'], hintStir: ['Rühren', 'Stir'], hintToss: ['Schwenken', 'Toss'],
  hintWash: ['Spülen', 'Wash'], hintServe: ['Servieren', 'Serve'], hintTrash: ['Wegwerfen', 'Trash'], hintSpray: ['Löschen', 'Spray'], hintTake: ['Bestellung aufnehmen', 'Take order'],
  hintThrow: ['Werfen', 'Throw'], hintDash: ['Sprint / Schubsen', 'Dash / Shove'], hintCombine: ['Kombinieren', 'Combine'], hintPour: ['Anrichten', 'Plate up'],
  btnGrab: ['Greifen', 'Grab'], btnAct: ['Aktion', 'Action'], btnThrow: ['Werfen', 'Throw'], btnDash: ['Sprint', 'Dash'], btnPut: ['Ablegen', 'Put'],
  // player card / profile
  overview: ['Übersicht', 'Overview'], playerCard: ['Spielerkarte', 'Player card'], privacy: ['Privatsphäre', 'Privacy'], editCard: ['Karte gestalten', 'Edit card'],
  hitRate: ['Trefferquote', 'Hit rate'], perGame: ['Gerichte pro Runde', 'Dishes per round'], levelsDone: ['Level geschafft', 'levels cleared'],
  chops: ['Schnitte', 'Chops'], thrownStat: ['Würfe', 'Throws'], memberSince: ['Dabei seit', 'Member since'],
  bio: ['Über mich', 'About me'], bioPh: ['z. B. „Ich schnipple, du kochst!“', 'e.g. "I chop, you cook!"'],
  statusLabel: ['Spielstil', 'Play style'], roleLabel: ['Lieblingsposten', 'Favourite station'], titleLabel: ['Titel', 'Title'],
  badgeLabel: ['Abzeichen auf der Karte', 'Badge on your card'], badgeHint: ['Hol dir Erfolge, um sie hier zu zeigen', 'Earn achievements to show them here'],
  cardColor: ['Kartenfarbe', 'Card colour'], none: ['Keins', 'None'],
  status_open: ['Sucht Mitspieler', 'Looking for team'], status_chill: ['Entspannt', 'Chill'], status_pro: ['Will gewinnen', 'Tryhard'], status_busy: ['Nicht stören', 'Do not disturb'],
  role_all: ['Allrounder', 'All-rounder'], role_chop: ['Schnippeln', 'Chopping'], role_cook: ['Kochen', 'Cooking'], role_wash: ['Abwasch', 'Dishes'], role_serve: ['Servieren', 'Serving'],
  pvOnline: ['Online-Status zeigen', 'Show online status'], pvStats: ['Statistiken für andere sichtbar', 'Stats visible to others'],
  pvRequests: ['Freundschaftsanfragen erlauben', 'Allow friend requests'], pvInvites: ['Lobby-Einladungen von Freunden', 'Lobby invites from friends'],
  blockedList: ['Freunde & Blockierte', 'Friends & blocked'], starsLabel: ['Sterne', 'Stars'], statsHidden: ['Statistiken sind privat', 'Stats are private'],
  gLinked: ['verknüpft', 'linked'], gNotLinked: ['nicht verknüpft', 'not linked'],
  sticker: ['Story-Sticker', 'Story sticker'], stickerBtn: ['Sticker teilen', 'Share sticker'], stickerSaved: ['Sticker gespeichert!', 'Sticker saved!'],
  stk_bold: ['Groß', 'Bold'], stk_list: ['Liste', 'List'], stk_badge: ['Abzeichen', 'Badge'], stkLight: ['Hell', 'Light'], stkDark: ['Dunkel', 'Dark'],
  stkSave: ['Speichern', 'Save'], stkShare: ['Teilen', 'Share'], myProfile: ['Mein Profil', 'My profile'], points: ['Punkte', 'Points'],
  restSub: ['Upgraden & einrichten', 'Upgrade & decorate'], installApp: ['Als App installieren', 'Install as app'], upgradeReady: ['Upgrade bereit!', 'Upgrade ready!'],
  err_requests_off: ['Dieser Spieler nimmt keine Anfragen an.', 'This player does not accept requests.'],
  err_invites_off: ['Dieser Spieler möchte gerade keine Einladungen.', 'This player does not want invites right now.'],
  err_bio_too_long: ['Text ist zu lang.', 'Text is too long.'], err_no_links: ['Links sind nicht erlaubt.', 'Links are not allowed.'], err_bad_color: ['Ungültige Farbe.', 'Invalid colour.'],
  err_bad_item: ['Ungültige Auswahl.', 'Invalid choice.'],
  served: ['Serviert', 'Served'], failed: ['Verpasst', 'Missed'], fires: ['Brände', 'Fires'], tips: ['Trinkgeld', 'Tips'], extinguished: ['Gelöscht', 'Put out'],
  results: ['Ergebnis', 'Results'], newBest: ['Neuer Rekord!', 'New best!'], rewards: ['Belohnungen', 'Rewards'], unlocked: ['Freigeschaltet', 'Unlocked'],
  levelUp: ['Level-Up!', 'Level up!'], achievement: ['Erfolg', 'Achievement'], waitingHost: ['Warte auf den Host …', 'Waiting for the host …'],
  backToLobby: ['Zurück zur Lobby', 'Back to lobby'], disconnected: ['Verbindung verloren – verbinde neu …', 'Connection lost – reconnecting …'],
  quitConfirm: ['Wirklich aufhören? Der Fortschritt dieser Runde geht verloren.', 'Really quit? This round’s progress will be lost.'],
  // multiplayer
  createLobby: ['Lobby erstellen', 'Create lobby'], joinLobby: ['Beitreten', 'Join'], lobbyCode: ['Lobby-Code', 'Lobby code'], publicLobbies: ['Offene Lobbys', 'Open lobbies'],
  noLobbies: ['Gerade keine offenen Lobbys. Erstelle doch eine!', 'No open lobbies right now. Create one!'], refresh: ['Aktualisieren', 'Refresh'],
  public: ['Öffentlich', 'Public'], private: ['Privat', 'Private'], maxPlayers: ['Max. Spieler', 'Max players'], mode: ['Modus', 'Mode'],
  host: ['Host', 'Host'], kick: ['Rauswerfen', 'Kick'], leave: ['Verlassen', 'Leave'], invite: ['Einladen', 'Invite'], readyBtn: ['Bereit!', 'Ready!'], notReady: ['Nicht bereit', 'Not ready'],
  startGame: ['Spiel starten', 'Start game'], waitingPlayers: ['Warte auf Mitspieler …', 'Waiting for players …'], chat: ['Chat', 'Chat'], say: ['Nachricht …', 'Message …'],
  scanToJoin: ['Scannen zum Beitreten', 'Scan to join'], copyLink: ['Link kopieren', 'Copy link'], copied: ['Kopiert!', 'Copied!'],
  kicked: ['Du wurdest aus der Lobby entfernt.', 'You were removed from the lobby.'], newHost: ['ist jetzt Host.', 'is now the host.'],
  invitedYou: ['lädt dich ein in', 'invites you to'], accept: ['Annehmen', 'Accept'], decline: ['Ablehnen', 'Decline'], editChef: ['Koch bearbeiten', 'Edit chef'],
  onlyHost: ['Nur der Host kann das ändern.', 'Only the host can change this.'], crazyMods: ['Verrückte Regeln', 'Crazy rules'], players: ['Spieler', 'Players'],
  lanHint: ['Freunde im selben WLAN können diesen Code scannen.', 'Friends on the same Wi-Fi can scan this code.'],
  // fun
  funTitle: ['Spaß-Modus', 'Fun mode'], funPick: ['Wähle ein Spiel', 'Pick a game'], mods: ['Verrückte Bedingungen', 'Crazy conditions'],
  // friends
  search: ['Suchen', 'Search'], searchPlayers: ['Spieler suchen …', 'Search players …'], requests: ['Anfragen', 'Requests'], sent: ['Gesendet', 'Sent'], blocked: ['Blockiert', 'Blocked'],
  addFriend: ['Hinzufügen', 'Add'], pending: ['Ausstehend', 'Pending'], remove: ['Entfernen', 'Remove'], block: ['Blockieren', 'Block'], unblock: ['Entsperren', 'Unblock'],
  report: ['Melden', 'Report'], reportReason: ['Grund der Meldung', 'Reason for report'], reported: ['Danke! Die Meldung wurde gespeichert.', 'Thanks! The report was saved.'],
  online: ['Online', 'Online'], offline: ['Offline', 'Offline'], noFriends: ['Noch keine Freunde. Such nach Spielern und schick eine Anfrage!', 'No friends yet. Search for players and send a request!'],
  requestSent: ['Anfrage gesendet!', 'Request sent!'], friendAdded: ['Ihr seid jetzt Freunde!', 'You are now friends!'], friendReq: ['möchte mit dir befreundet sein', 'wants to be your friend'],
  // wardrobe
  body: ['Körper', 'Body'], face: ['Gesicht', 'Face'], hair: ['Haare', 'Hair'], hats: ['Hüte', 'Hats'], outfit: ['Outfit', 'Outfit'], extras: ['Extras', 'Extras'],
  shape: ['Form', 'Shape'], size: ['Größe', 'Size'], skinColor: ['Hautfarbe', 'Skin colour'], eyes: ['Augen', 'Eyes'], eyeColor: ['Augenfarbe', 'Eye colour'],
  brows: ['Augenbrauen', 'Brows'], nose: ['Nase', 'Nose'], mouth: ['Mund', 'Mouth'], cheeks: ['Bäckchen', 'Blush'], hairStyle: ['Frisur', 'Hairstyle'], hatHair: ['Haare unter dem Hut', 'Hair under the hat'], hairColor: ['Haarfarbe', 'Hair colour'],
  hatColor: ['Hutfarbe', 'Hat colour'], outfitColor: ['Stofffarbe', 'Fabric colour'], pattern: ['Muster', 'Pattern'], gloves: ['Handschuhe', 'Gloves'], shoes: ['Schuhe', 'Shoes'],
  faceAcc: ['Gesichts-Extras', 'Face extras'], neck: ['Am Hals', 'Neck'], backAcc: ['Auf dem Rücken', 'On the back'], randomize: ['Zufall', 'Randomize'], reset: ['Zurücksetzen', 'Reset'],
  buy: ['Kaufen', 'Buy'], owned: ['Im Besitz', 'Owned'], equip: ['Anziehen', 'Equip'], bossReward: ['Boss-Belohnung', 'Boss reward'], googleReward: ['Google-Bonus', 'Google bonus'],
  saved: ['Gespeichert!', 'Saved!'], unsaved: ['Ungespeicherte Änderungen', 'Unsaved changes'], on: ['An', 'On'], off: ['Aus', 'Off'],
  // restaurant
  restaurantName: ['Name des Restaurants', 'Restaurant name'], upgrades: ['Ausbau', 'Upgrades'], decoration: ['Deko', 'Decoration'], themes: ['Einrichtung', 'Interior'],
  shop: ['Laden', 'Shop'], maxed: ['Maximal', 'Maxed'], slot: ['Platz', 'Slot'], empty: ['leer', 'empty'], restaurantLevel: ['Restaurant-Stufe', 'Restaurant level'],
  achievements: ['Erfolge', 'Achievements'], stats: ['Statistik', 'Stats'], gamesPlayed: ['Spiele', 'Games'], playTime: ['Spielzeit', 'Play time'],
  // settings
  audio: ['Audio', 'Audio'], graphics: ['Grafik', 'Graphics'], controls: ['Steuerung', 'Controls'], touch: ['Touch', 'Touch'], camera: ['Kamera', 'Camera'], language: ['Sprache', 'Language'], account: ['Konto', 'Account'],
  master: ['Gesamt', 'Master'], music: ['Musik', 'Music'], sfx: ['Effekte', 'Sound effects'], mute: ['Stumm', 'Mute'],
  quality: ['Qualität', 'Quality'], q_low: ['Niedrig', 'Low'], q_medium: ['Mittel', 'Medium'], q_high: ['Hoch', 'High'], q_ultra: ['Ultra', 'Ultra'],
  resolution: ['Auflösung', 'Resolution'], fullscreen: ['Vollbild', 'Fullscreen'], showFps: ['FPS anzeigen', 'Show FPS'], particles: ['Partikel', 'Particles'],
  zoom: ['Zoom', 'Zoom'], tilt: ['Neigung', 'Tilt'], shake: ['Wackeln', 'Shake'], follow: ['Mitführen', 'Follow speed'],
  sensitivity: ['Empfindlichkeit', 'Sensitivity'], gesturesOpt: ['Gesten (Rühren, Schneiden …)', 'Gestures (stir, chop …)'], touchControls: ['Touch-Steuerung', 'Touch controls'],
  auto: ['Automatisch', 'Automatic'], joystick: ['Joystick-Größe', 'Joystick size'], leftHanded: ['Linkshänder-Layout', 'Left-handed layout'], vibration: ['Vibration', 'Vibration'],
  pressKey: ['Taste drücken …', 'Press a key …'], resetKeys: ['Standard', 'Defaults'], changePw: ['Passwort ändern', 'Change password'], oldPw: ['Altes Passwort', 'Old password'], newPw: ['Neues Passwort', 'New password'],
  k_up: ['Hoch', 'Up'], k_down: ['Runter', 'Down'], k_left: ['Links', 'Left'], k_right: ['Rechts', 'Right'], k_interact: ['Holen / Ablegen', 'Grab / Put down'],
  k_action: ['Aktion (Schneiden, Rühren, Löschen)', 'Action (chop, stir, spray)'], k_throw: ['Werfen (halten = weiter)', 'Throw (hold = further)'], k_drop: ['Fallen lassen', 'Drop'], k_dash: ['Sprint / Schubsen', 'Dash / Shove'], k_emote: ['Jubeln', 'Cheer'], k_pause: ['Pause', 'Pause'], spinHint: ['Ziehen zum Drehen', 'Drag to spin'],
  mouseHelp: ['WASD = laufen · Maus = umdrehen & umschauen · Linksklick = holen / ablegen · Rechtsklick = werfen (gedrückt halten = weiter werfen) · Rechtsklick ohne etwas in der Hand an Brett oder Topf = Nah-Ansicht zum Schneiden / Rühren. Alles lässt sich oben umbelegen – auch auf Maustasten.', 'WASD = walk · mouse = turn & look around · left click = grab / put down · right click = throw (hold = throw further) · right click empty-handed at a board or pot = close-up to chop / stir. Everything can be rebound above – mouse buttons too.'],
  m_MouseLeft: ['L-Klick', 'L-Click'], m_MouseRight: ['R-Klick', 'R-Click'], m_MouseMiddle: ['M-Klick', 'M-Click'], m_Mouse4: ['Maus 4', 'Mouse 4'], m_Mouse5: ['Maus 5', 'Mouse 5'],
  pressKeyOrMouse: ['Taste oder Maustaste …', 'Key or mouse button …'],
  mouseAim: ['Koch dreht sich zur Maus', 'Chef turns toward the mouse'],
  minigamesOpt: ['Nah-Ansicht beim Schneiden & Rühren', 'Close-up chopping & stirring'],
  mgChop: ['Maus oder Finger hoch und runter – schneiden!', 'Move mouse or finger up and down – chop!'],
  mgStir: ['Im Kreis um den Topf bewegen – umrühren!', 'Circle around the pot – stir!'],
  mgWash: ['Mit dem Schwamm über die Flecken rubbeln!', 'Scrub the spots with the sponge!'],
  mgLeave:['oder einfach loslaufen = fertig', 'or just walk away = done'],
  mgKeys: ['oder Aktionstaste tippen', 'or tap the action key'],
  dishRatings: ['Gäste-Bewertung', 'Guest rating'],
  why_floor: ['vom Boden!', 'off the floor!'], why_overdone: ['verkocht', 'overcooked'], why_slow: ['zu langsam', 'too slow'], why_wrong: ['falsches Essen!', 'wrong dish!'],
  hintThrowHold: ['Werfen (halten = weiter)', 'Throw (hold = further)'], hintFloor: ['Vom Boden aufheben', 'Pick up from the floor'],
  // loading
  tip: ['Tipp', 'Tip'], connecting: ['Verbinde …', 'Connecting …'], preparing: ['Küche wird vorbereitet …', 'Preparing the kitchen …'],
  // misc
  creditsText: ['Ein Spiel von Goofy Studio. Code, 3D-Figuren, Musik und Sounds sind prozedural/originell für dieses Spiel erstellt. Zusätzliche 3D-Modelle (CC-BY):', 'A Goofy Studio game. Code, 3D characters, music and sounds were made procedurally/originally for this game. Additional 3D models (CC-BY):'],
  guestBadge: ['Gast', 'Guest'], you: ['Du', 'You'], version: ['Version', 'Version'], connectionLost: ['Verbindung unterbrochen', 'Connection lost'],
  rotateHint: ['Dreh dein Gerät für mehr Platz!', 'Rotate your device for more room!'],
  welcomeSkin: ['Danke fürs Google-Login! Die Sternenhaube und der Galaxie-Kittel gehören jetzt dir.', 'Thanks for signing in with Google! The Star Toque and Galaxy Coat are now yours.'],
} as const;

export type StrKey = keyof typeof S;
let lang: Lang = 'de';
export function setLang(l: Lang) { lang = l; document.documentElement.lang = l; }
export function getLang() { return lang; }
export function t(k: StrKey | string): string {
  const e = (S as Record<string, readonly [string, string]>)[k];
  if (!e) return k;
  return e[lang === 'de' ? 0 : 1];
}
export function L(x: L10n | undefined): string { return x ? x[lang] ?? x.de : ''; }
export function errText(code: string | undefined): string {
  const k = 'err_' + (code ?? 'unknown');
  return k in S ? t(k) : t('err_unknown');
}
export function fmtTime(sec: number): string {
  if (sec < 0) return '∞';
  const s = Math.ceil(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
