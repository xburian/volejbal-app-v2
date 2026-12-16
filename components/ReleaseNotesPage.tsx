import React from 'react';
import { Sparkles, Zap, CheckCircle2, Smartphone, Layout, FlaskConical, CreditCard, ArrowLeft, Trophy, BookOpen, UserCircle, BarChart3, Target, Puzzle, RefreshCw, Repeat2, Link, PawPrint, Swords, Download, Ticket, Bug, MessageSquarePlus, Eye, Clock, AlertTriangle, Users } from 'lucide-react';

interface ReleaseNotesPageProps {
  onClose: () => void;
}

interface ChangeEntry {
  icon: React.ReactNode;
  title: string;
  items: string[];
}

const versions: { version: string; date: string; title: string; changes: ChangeEntry[] }[] = [
  {
    version: '1.15.0',
    date: '30. 11. 2026',
    title: 'Minimální počet hráčů, sjednocení kapacity & mobilní detail zápasu',
    changes: [
      {
        icon: <AlertTriangle size={16} />,
        title: 'Minimální počet hráčů & upozornění',
        items: [
          'Nové nastavení minimálního počtu hráčů (minPlayers) pro každý sport v Nastavení → Typy sportů (výchozí hodnoty: Volejbal 6, Tenis 2, Badminton 2)',
          'Výrazný varovný banner v detailu nadcházející události (viditelný na desktopu i napříč všemi mobilními záložkami), dokud není dosažen minimální počet hráčů',
        ],
      },
      {
        icon: <Users size={16} />,
        title: 'Sjednocení kapacity v seznamu a detailu události',
        items: [
          'Seznam událostí (EventList / EventCard) nyní spolehlivě přebírá nakonfigurovaný limit Max hráčů z nastavení týmu stejně jako detail události',
          'Sjednocená logika načítání konfigurace sportu (resolveSportConfig) včetně správných výchozích hodnot pro jednotlivé sporty',
        ],
      },
      {
        icon: <Smartphone size={16} />,
        title: 'Mobilní detail události & plynulá navigace',
        items: [
          'Připnutý přepínač záložek (Účastníci / Týmy & Skóre / Platba) se směrovou animací přechodu a podporou přejetí prstem (swipe)',
          'Sbalitelný informační banner hlavičky v mobilním detailu události pro více místa na obsah',
        ],
      },
    ],
  },
  {
    version: '1.14.0',
    date: '17. 10. 2026',
    title: 'Hráčský profil, gamifikace & FUT herní karty',
    changes: [
      {
        icon: <UserCircle size={16} />,
        title: 'Hráčská karta & Osobní profil (FUT styl)',
        items: [
          'Nový osobní hráčský profil (Player Dashboard) s designem sběratelské FUT/RPG karty a kovovým orámováním podle dosažené divize',
          'Možnost volby preferované herní pozice (Nahrávač, Smečař, Blokař, Univerzál, Libero, Všestranný) a vlastního hráčského motta',
          'Animovaný indikátor série docházky (Streak) s plamenem 🔥 pro 3 a více účastí v řadě',
          'Pětibodový parametrický SVG radarový profil (50–99) měřící Spolehlivost (SPO), Formu (FOR), Koncovky (CLU), Týmovost (TÝM) a Výdrž (VÝD)',
          'Nově přihlášený uživatel je po přihlášení automaticky přivítán na své hráčské kartě',
        ],
      },
      {
        icon: <Trophy size={16} />,
        title: 'Gamifikace, XP levely (1–50+) & Divize',
        items: [
          'Propracovaný systém postupu z Levelu 1 až 50+ v 6 divizích: Bronz, Stříbro, Zlato, Platina, Diamant a Síň slávy',
          'Férové získávání XP primárně za docházku (+100 XP za účast, +30 XP za včasné přihlášení Early Bird >48h, +25 XP za včasnou platbu)',
          'Bonusové XP za hru a bojovnost (+10 XP za set, +15 XP za výhru setu, +30 XP za výhru zápasu, +25 XP za těsnou koncovku a +40 XP za MVP)',
          'Ochrana proti ztrátě úrovně (monotonní high-water mark): dosažený level vám již nikdo nevezme',
          'Sezónní zmrazení streaku: letní a vánoční pauzy delší než 14 dní nepřeruší vaši sérii docházky',
        ],
      },
      {
        icon: <Target size={16} />,
        title: 'Výzvy, Síň slávy & Zápasová ocenění',
        items: [
          'Týdenní, měsíční i celoživotní výzvy (Questy) s interaktivními ukazateli postupu a okamžitými XP odměnami',
          'Síň slávy s přehledem odemčených trofejí a praktickou nápovědou pro získání zbývajících',
          'Hlasování o oceněních zápasu (Hráč zápasu MVP 🌟, Fair-play hráč 🤝 a Železný muž 🛡️) přímo v detailu každé odehrané události',
        ],
      },
      {
        icon: <Sparkles size={16} />,
        title: 'Anti-toxická veřejná vizitka & Navigace',
        items: [
          'Kliknutím na kteréhokoliv spoluhráče v seznamu účastníků nebo v rozpisu týmů se otevře jeho veřejná prestižní vizitka',
          'Veřejná vizitka záměrně neobsahuje negativní metriky ani dovednostní radar, aby podporovala přátelskou a pozitivní atmosféru',
          'Nová 4slotová mobilní navigace s vyhrazenou záložkou Můj Profil',
          'Desktopový segmentovaný přepínač Zápasy | Statistiky | Hráč a rychlý přístup přes profilový pozdrav v záhlaví',
        ],
      },
    ],
  },
  {
    version: '1.13.0',
    date: '13. 10. 2026',
    title: 'UX Architektura, boční panely & moderní přihlašování',
    changes: [
      {
        icon: <Layout size={16} />,
        title: 'Nová architektura rozhraní & Drawery',
        items: [
          'Nastavení přesunuto z nepřehledného modálu do pravého vysouvacího panelu (SettingsDrawer) s rozdělením do 4 záložek: Profil, Účty, Sporty a Tým',
          'Nové uživatelské menu (AppMenuDrawer) sjednocuje správu, nástroje, exporty i odhlašování a odstraňuje shluk 8 ikon v záhlaví',
          'Rychlé přepínání hlavních obrazovek (Zápasy vs. Statistiky) pomocí moderních segmentovaných záložek',
          'Kompaktní týdenní zobrazení kalendáře (přepínač Týden / Měsíc) šetří přes 200 px vertikálního prostoru na výšku pro okamžitý přehled zápasů',
        ],
      },
      {
        icon: <Sparkles size={16} />,
        title: 'Moderní sportovní Login obrazovky',
        items: [
          'Nový design přihlašovací obrazovky s atletickou vizuální identitou, gradientním pozadím a ambientními světelnými efekty na desktopu',
          'Mobilní verze bez kompromisů: plné roztažení do všech rohů obrazovky (edge-to-edge 100dvh) bez okrajových mezer či plovoucích karet',
          'Čistý flat design na mobilu s rychlým výběrem hráčů, zjednodušenými vstupy a okamžitým vytvořením nového profilu i týmu',
          'Interaktivní karty hráčů s mikroanimacemi při najetí myší a stylovými barevnými avatary',
          'Rychlé vyhledávání hráčů bez ohledu na diakritiku a tlačítkem pro okamžité vymazání hledání',
          'Sjednocený vizuální styl i pro přihlašovací obrazovku týmu (TeamLoginScreen)',
        ],
      },
      {
        icon: <RefreshCw size={16} />,
        title: 'Plovoucí toast & animace obnovy dat',
        items: [
          'Plovoucí notifikační toast (ReloadToast) v pravém dolním rohu informuje o průběhu i úspěšném dokončení synchronizace dat',
          'Plynulá rotace ikony obnovy na desktopu, v mobilní hlavičce i v uživatelském menu s garancí zřetelné vizuální odezvy',
        ],
      },
      {
        icon: <Smartphone size={16} />,
        title: 'Kompletní přepracování mobilního rozložení',
        items: [
          'Fixní výška viewportu (100dvh) a nativní scroll bez poskakování systémových lišt',
          'Vždy viditelná sticky hlavička (MobileHeader) s elegantním atletickým gradientem',
          'Zvýšené akční tlačítko (elevated FAB) pro přidání nové události ve spodní navigaci',
          'Odstranění duplicitních tlačítek zpět a dvojitých scrollbarů v detailu události',
          'Týdenní páska kalendáře jako výchozí zobrazení na mobilu pro okamžitý přehled zápasů',
        ],
      },
    ],
  },
  {
    version: '1.12.0',
    date: '11. 10. 2026',
    title: 'Čas události, neblokující obnova & ergonomie skóre',
    changes: [
      {
        icon: <Clock size={16} />,
        title: 'Zobrazení a inline úprava času události',
        items: [
          'V hlavičce detailu události je nyní zřetelně zobrazen čas konání s ikonou hodin',
          'Rychlá možnost inline úpravy času přímo v detailu události bez nutnosti otevírat modální okno',
          'Podpora uložení (Enter / ikona potvrzení) i zrušení (Escape / ikona křížku)',
        ],
      },
      {
        icon: <RefreshCw size={16} />,
        title: 'Neblokující obnova dat na pozadí',
        items: [
          'Intervalové a pozadní načítání dat již nezamyká celou obrazovku bílým překryvem',
          'Během aktualizace dat na pozadí se zobrazuje decentní indikátor v rohu obrazovky',
          'Plnohodnotný překryv se zobrazí pouze při prvním načtení aplikace bez existujících dat',
        ],
      },
      {
        icon: <Trophy size={16} />,
        title: 'Ergonomie zadávání skóre a číselných hodnot',
        items: [
          'Při editaci skóre setů již v polích nevisí nucená nula — vstupy umožňují přirozené mazání a psaní',
          'Při vytváření nového setu se zobrazují čisté placeholder nuly namísto pevných hodnot',
          'Vylepšena editace maximálního počtu hráčů a výchozí ceny v nastavení sportů',
        ],
      },
    ],
  },
  {
    version: '1.11.0',
    date: '12. 8. 2026',
    title: 'Automatická účast & oprava žebříčku',
    changes: [
      {
        icon: <Zap size={16} />,
        title: 'Automatická účast',
        items: [
          'Nová sekce v Nastavení — vyberte sporty, u kterých chcete být automaticky přihlášeni',
          'Při vytvoření nové události daného sportu vás aplikace okamžitě přidá jako účastníka',
          'Funguje i pro hromadně vytvořené opakující se události',
        ],
      },
      {
        icon: <BarChart3 size={16} />,
        title: 'Oprava žebříčku — kompozitní skóre',
        items: [
          'Žebříček nyní řadí podle skóre = ELO × docházka, ne jen podle samotného ELO',
          'Hráč s vysokým ELO ale nízkou docházkou se nemůže dostat na 1. místo',
          'Sloupec „Skóre" zobrazuje kompozitní skóre, v závorce surové ELO',
          'Opravena chyba: status „možná" nyní správně resetuje sérii docházky (stejně jako „nejdu")',
        ],
      },
    ],
  },
  {
    version: '1.10.0',
    date: '15. 6. 2026',
    title: 'Předpověď počasí v detailu události',
    changes: [
      {
        icon: <Sparkles size={16} />,
        title: 'Počasí v hlavičce události',
        items: [
          'Detail události zobrazuje předpověď počasí pro Brno (Open-Meteo API, zdarma)',
          'Velký emoji, český popis (Jasno, Zataženo, Déšť…), min/max teplota, srážky',
          'Zobrazí se jen pro události v rámci 16denního výhledu — starší a vzdálené tiše skryje',
          'Výsledky se ukládají do sessionStorage — žádné zbytečné opakované volání API',
        ],
      },
    ],
  },
  {
    version: '1.9.0',
    date: '11. 6. 2026',
    title: 'Automatické obnovení dat',
    changes: [
      {
        icon: <Eye size={16} />,
        title: 'Obnovení při návratu do záložky',
        items: [
          'Když se vrátíte do záložky po více než 30 sekundách, data se automaticky obnoví',
          'Události, uživatelé, bankovní účty i konfigurace sportů — vše se aktualizuje najednou',
          'Žádná zbytečná volání — pokud jste byli pryč méně než 30 s, obnovení se přeskočí',
        ],
      },
      {
        icon: <RefreshCw size={16} />,
        title: 'Tlačítko „Obnovit data"',
        items: [
          'Nové tlačítko 🔄 v desktopové hlavičce — kliknutím okamžitě načtete aktuální data',
          'Na mobilu se tlačítko zobrazuje v hlavičce na úvodní obrazovce kalendáře',
          'Užitečné, když víte, že se změnila účast nebo platby jiných hráčů',
        ],
      },
    ],
  },
  {
    version: '1.8.0',
    date: '26. 5. 2026',
    title: 'Náměty a chyby — Issue Tracker',
    changes: [
      {
        icon: <Bug size={16} />,
        title: 'Issue Tracker',
        items: [
          'Nový výsuvný panel z pravé strany pro hlášení chyb a návrhů na vylepšení',
          'Formulář s názvem, popisem a štítkem (Bug 🐛 / Vylepšení ✨)',
          'Správa stavu: K vyřešení → Rozpracováno → Hotovo (může měnit kdokoliv)',
          'Filtrování podle stavu s živými počty',
          'Optimistické aktualizace — změny se projeví okamžitě',
        ],
      },
      {
        icon: <Sparkles size={16} />,
        title: 'Animace',
        items: [
          'Plynulý slide-in panel z pravé strany s pružinovým efektem',
          'Postupné vysouvání karet s 50ms zpožděním',
          'Fade-in pozadí a formuláře',
        ],
      },
      {
        icon: <MessageSquarePlus size={16} />,
        title: 'Integrace',
        items: [
          'Fialové tlačítko 💬 v desktopové hlavičce',
          'Odkaz „Náměty a chyby" v mobilním nastavení',
          'Data uložena v Redis — sdílená mezi všemi uživateli',
        ],
      },
      {
        icon: <CheckCircle2 size={16} />,
        title: 'Testy',
        items: [
          '16 nových testů (celkem 290): vykreslení, formulář, filtry, stavy, mazání, prázdný stav',
        ],
      },
    ],
  },
  {
    version: '1.7.0',
    date: '15. 5. 2026',
    title: 'Export kalendáře, Multisport karta a vylepšení ceny',
    changes: [
      {
        icon: <Download size={16} />,
        title: 'Export do kalendáře',
        items: [
          'Export všech nadcházejících událostí do .ics souboru jedním kliknutím',
          'Každá událost obsahuje datum, čas, místo, cenu a počet účastníků',
          'Automatická délka 2 hodiny pro každou událost',
          'Tlačítko v desktopové hlavičce i v mobilním kalendáři',
          'Kompatibilní s Google Calendar, Apple Calendar, Outlook a dalšími',
        ],
      },
      {
        icon: <Ticket size={16} />,
        title: 'Multisport karta',
        items: [
          'Nové zaškrtávací políčko „Mám Multisport kartu" v nastavení profilu',
          'U události se zobrazí počet hráčů s Multisport kartou (🎫 badge)',
          'Po najetí myší na badge se zobrazí jména držitelů karty',
          'Čistě informativní — cena za osobu se nemění',
        ],
      },
      {
        icon: <CreditCard size={16} />,
        title: 'Vylepšení zadávání ceny',
        items: [
          'Při kliknutí do pole ceny se hodnota 0 automaticky vymaže',
          'Po opuštění prázdného pole se hodnota vrátí na 0',
          'Platí při vytváření události i při úpravě ceny v detailu',
          'Snazší zadávání — není třeba ručně mazat výchozí nulu',
        ],
      },
      {
        icon: <FlaskConical size={16} />,
        title: 'Testy',
        items: [
          '9 nových testů pro iCal export (struktura, filtrování, escapování, více událostí)',
          '274 testů celkem — vše prochází',
        ],
      },
    ],
  },
  {
    version: '1.6.0',
    date: '11. 5. 2026',
    title: 'Redesign statistik & opakované události',
    changes: [
      {
        icon: <BarChart3 size={16} />,
        title: 'Nový statistický engine',
        items: [
          'ELO rating systém — hodnocení síly hráče (start 1000, K=32)',
          'Forma — trend posledních 5/10 zápasů vs celková úspěšnost',
          'Denní rozložení — heatmapa docházky Po–Ne',
          'Nemesis & Oblíbenec — nejhorší a nejlepší soupeř (min. 3 zápasy)',
          'Clutch faktor — úspěšnost v těsných setech (≤3 body)',
          'Zdraví událostí — průměrná naplněnost, nejvyrovnanější zápasy',
        ],
      },
      {
        icon: <Trophy size={16} />,
        title: 'Redesign stránky statistik',
        items: [
          'Žebříček — tabulka hráčů řazená podle ELO s tooltipy',
          'SVG sparkline grafy pro vizualizaci formy',
          'Přehled — zjednodušené dlaždice: Odehráno, Docházka (vs všechny události), Výhry, Sety, ELO',
          'Odstraněno: Platby, Zaplaceno, Dluh, Oblíbené místo, Spolehlivost, Podle sportu',
          '10 odznaků včetně Comeback King, Clutch Hráč, Všední Válečník',
          'Dvojice — práh zvýšen na min. 3 společné zápasy',
        ],
      },
      {
        icon: <Repeat2 size={16} />,
        title: 'Opakované události',
        items: [
          'Nový přepínač „Opakovat událost" v modálu vytváření',
          'Frekvence: každý týden / každé 2 týdny',
          'Počet opakování: 2–26 (max půl roku)',
          'Batch API — všechny události vytvořeny atomicky jedním voláním',
          'Tlačítko dynamicky zobrazuje počet (např. „Vytvořit 8 událostí")',
        ],
      },
      {
        icon: <Target size={16} />,
        title: 'Ochrana minulých událostí',
        items: [
          'Tlačítko „Jdu hrát" se nezobrazuje u proběhlých událostí',
          'Přepínače „Jdu" / „Nejdu" jsou u starých událostí neaktivní',
        ],
      },
      {
        icon: <FlaskConical size={16} />,
        title: 'Testy',
        items: [
          '30 nových testů pro statsEngine (ELO, forma, heatmapa, nemesis, clutch, leaderboard)',
          '18 testů pro opakované události (recurrence + CreateEventModal)',
          '265 testů celkem — vše prochází',
        ],
      },
    ],
  },
  {
    version: '1.5.0',
    date: '16. 4. 2026',
    title: 'Persistence, statistiky setů a refaktoring',
    changes: [
      {
        icon: <RefreshCw size={16} />,
        title: 'Přihlášení přežije reload',
        items: [
          'Po obnovení stránky v prohlížeči zůstanete přihlášeni',
          'Vybraná událost a mobilní pohled se ukládají do URL a localStorage',
          'URL obsahuje parametry ?event=ID&view=detail — lze sdílet odkaz na konkrétní událost',
        ],
      },
      {
        icon: <Link size={16} />,
        title: 'Událost v URL',
        items: [
          'Vybraná událost se ukládá do URL parametru ?event=...',
          'Při reloadu se zobrazí stejná událost místo první nadcházející',
          'Mobilní pohled (detail/statistiky/changelog) se také ukládá do URL',
        ],
      },
      {
        icon: <Swords size={16} />,
        title: 'Statistiky setů',
        items: [
          'Moje statistiky nyní zobrazují sety: výhry:prohry (X%)',
          'Nejlepší dvojice — řazení podle kombinace výher + výkonu v setech (60:40 blend)',
          'Dvojice zobrazují záznam setů: „sety 7:4 (64%)"',
          'Top 5 dvojic místo 3',
          'Konzistentní počítání her se systémem vyvažování týmů',
        ],
      },
      {
        icon: <PawPrint size={16} />,
        title: 'Názvy týmů — zvířata',
        items: [
          'Týmy se nyní jmenují podle zvířat: Vlci, Orli, Medvědi, Tygři, Lvi, Panteři, Jestřábi, Sokoli, Rysové, Žraloci',
          'Existující události zachovávají původní názvy',
        ],
      },
      {
        icon: <CheckCircle2 size={16} />,
        title: 'Odstraněné statistiky',
        items: [
          'Odstraněn „MVP Žebříček" (docházka) a „Spolehlivost plateb" ze stránky statistik',
          'Přehlednější statistiky zaměřené na výkon a hru',
        ],
      },
      {
        icon: <Layout size={16} />,
        title: 'Refaktoring App.tsx',
        items: [
          'App.tsx rozdělen do 3 custom hooks: usePersistedAuth, useUrlState, useDataLoading',
          'Autentizace, URL persistence a načítání dat odděleny do samostatných souborů',
          'App.tsx zmenšen z 461 na ~280 řádků čistého renderovacího kódu',
        ],
      },
      {
        icon: <FlaskConical size={16} />,
        title: 'Testy',
        items: [
          '10 nových testů pro statistiky setů: personalStats, duoStats, konzistence s teamBalancerem',
          '217 testů celkem — vše prochází',
        ],
      },
    ],
  },
  {
    version: '1.4.0',
    date: '13. 4. 2026',
    title: 'Multi-strategie míchání týmů',
    changes: [
      {
        icon: <Repeat2 size={16} />,
        title: 'Různé týmy při každém zamíchání',
        items: [
          'Tlačítko „Zamíchat" nyní pokaždé vytvoří jiné složení týmů',
          '3 vyvažovací strategie se střídají: Jittered Snake Draft, Greedy Swap, Random Partition',
          'Algoritmus se vyhýbá předchozímu složení — nové týmy jsou vždy odlišné',
          'Všechny strategie zachovávají vyváženost — rozdíl v celkovém ratingu týmů zůstává minimální',
        ],
      },
      {
        icon: <BarChart3 size={16} />,
        title: '3 vyvažovací strategie',
        items: [
          'Jittered Snake Draft — snake-draft s náhodným šumem na ratingy, jinak seřazení hráči každé kolo',
          'Greedy Swap — náhodné rozdělení + iterativní výměny hráčů pro minimální rozdíl ratingu',
          'Random Partition — náhodné rozdělení + hill-climbing optimalizace nejlepší výměnou',
        ],
      },
      {
        icon: <FlaskConical size={16} />,
        title: 'Testy',
        items: [
          '20 nových testů pro multi-strategie: teamsAreSame, previousTeams, jitteredSnakeDraft, greedySwapBalance, randomPartitionBalance',
          '47 testů v teamBalancer, 207 testů celkem',
        ],
      },
    ],
  },
  {
    version: '1.3.0',
    date: '6. 4. 2026',
    title: 'Chytré týmy, skóre setů a refaktoring',
    changes: [
      {
        icon: <BarChart3 size={16} />,
        title: 'Vyvážené rozdělení týmů',
        items: [
          'Týmy se nyní rozdělují podle výkonnosti hráčů (poměr výher a skóre setů)',
          'Snake-draft algoritmus — nejsilnější hráč do jednoho týmu, druhý nejsilnější do druhého, atd.',
          'Hráči s méně než 3 odehranými hrami dostanou průměrné hodnocení skupiny (minimální datový práh)',
          'Blended rating: 60 % poměr výher + 40 % výkon v setech',
          'Plně zpětně kompatibilní — funguje i pro události bez historie',
        ],
      },
      {
        icon: <Target size={16} />,
        title: 'Sledování skóre setů',
        items: [
          'U každé hry lze zadat skóre jednotlivých setů (např. 25:20, 18:25, 15:12)',
          'Přehledné zobrazení s barevným zvýrazněním vítězných setů',
          'Souhrn setů (např. 2:1 na sety) pod výsledky',
          'Skóre se ukládá i do historie her a zobrazuje se u předchozích kol',
          'Data ze setů zlepšují přesnost vyvažování týmů',
        ],
      },
      {
        icon: <Puzzle size={16} />,
        title: 'Refaktoring EventDetail',
        items: [
          'Monolitní komponenta (1 133 řádků) rozdělena do 14 souborů',
          'Největší soubor má nyní max 219 řádků — snadnější čtení a údržba',
          '4 custom hooks: useTeamManagement, useScoreTracking, useParticipants, usePhotoUpload',
          '6 sub-komponent: Header, ParticipantList, WaitlistSection, TeamSection, ScoreEditor, PaymentSection',
          'IBAN konverze přesunuta do utils/iban.ts',
          'Všechny importy používají @/ path alias místo relativních cest',
        ],
      },
      {
        icon: <RefreshCw size={16} />,
        title: 'UX vylepšení',
        items: [
          'Tlačítko „Zamíchat" / „Nová hra" se animuje při míchání týmů',
          'Kompaktnější přihlašovací obrazovka — horizontální layout s menším paddingem',
          'Odebrán sport Fotbal a Florbal — aplikace podporuje Volejbal, Tenis a Badminton',
          'Týmy se automaticky aktualizují při změně účastníků (přidání / odebrání hráče)',
        ],
      },
      {
        icon: <FlaskConical size={16} />,
        title: 'Testy',
        items: [
          '27 testů pro teamBalancer — snake-draft, blended rating, minimální práh, zpětná kompatibilita',
          '185 testů celkem — vše prochází',
        ],
      },
    ],
  },
  {
    version: '1.2.0',
    date: '29. 3. 2026',
    title: 'Více her, async platby a stabilita',
    changes: [
      {
        icon: <CreditCard size={16} />,
        title: 'Okamžité platby',
        items: [
          'Zaškrtnutí „Zaplaceno" se projeví okamžitě bez načítání celé stránky',
          'Změna účasti (Jdu / Nejdu) je nyní okamžitá s pozadovým uložením',
          'Při chybě se stav automaticky vrátí zpět (rollback)',
          'Každý účastník má vlastní indikátor ukládání místo blokování celé obrazovky',
        ],
      },
      {
        icon: <Trophy size={16} />,
        title: 'Více her na událost',
        items: [
          'Po označení vítěze lze zamíchat nové týmy a hrát další kolo',
          'Kompletní historie her s přehledem týmů a výherců u každé události',
          'Statistiky (výhry, win streak, duo stats) počítají všechna odehraná kola',
        ],
      },
      {
        icon: <BookOpen size={16} />,
        title: 'Seznam změn',
        items: [
          'Nová stránka „Seznam změn" s přehledem všech verzí',
          'Přístupná z desktopové hlavičky (ℹ️) i z mobilního nastavení',
        ],
      },
      {
        icon: <UserCircle size={16} />,
        title: 'Úprava profilu',
        items: [
          'Změna jména přímo v nastavení — klikněte na tužku vedle jména',
          'Změna nebo odebrání profilové fotky v nastavení',
          'Nastavení přejmenováno na „Nastavení" s profilem i bankovním účtem na jednom místě',
        ],
      },
      {
        icon: <CheckCircle2 size={16} />,
        title: 'Opravy a vylepšení',
        items: [
          'Seznam účastníků se již nepřeuspořádává po synchronizaci — stabilní řazení podle jména (česká abeceda)',
          'Zaškrtávací políčko „Zaplaceno / Nezaplaceno" má fixní šířku — text se nepohybuje',
        ],
      },
    ],
  },
  {
    version: '1.1.0',
    date: '29. 3. 2026',
    title: 'Mobilní redesign a rozdělení kódu',
    changes: [
      {
        icon: <Smartphone size={16} />,
        title: 'Přepracované mobilní rozhraní',
        items: [
          'Mobilní zobrazení po sekcích — kalendář, detail události a statistiky na samostatných obrazovkách',
          'Spodní navigační lišta s tlačítky Kalendář, ➕ (nová událost), Statistiky a Nastavení',
          'Kontextová hlavička — název aplikace na kalendáři, šipka zpět + název na detailu',
          'Plynulé animace přechodů mezi sekcemi (slide + fade)',
          'Přihlašovací obrazovka na celou šířku displeje na mobilu',
        ],
      },
      {
        icon: <Layout size={16} />,
        title: 'Rozdělení kódu',
        items: [
          'App.tsx zmenšen z 512 na 276 řádků',
          'Nové komponenty: EventCard, EventList, MobileBottomNav, MobileHeader',
          'Výpočet dluhů extrahován do čisté funkce (utils/debt.ts)',
        ],
      },
      {
        icon: <FlaskConical size={16} />,
        title: 'Nové testy',
        items: [
          '42 nových testů v 5 souborech',
          'Pokrytí: výpočet dluhů, karty událostí, seznamy, navigace, hlavička',
        ],
      },
    ],
  },
  {
    version: '1.0.0',
    date: '28. 3. 2026',
    title: 'Základní verze',
    changes: [
      {
        icon: <Sparkles size={16} />,
        title: 'Funkce',
        items: [
          'Správa sportovních událostí — vytváření, úprava, mazání',
          'Kalendářové zobrazení s přehledem nadcházejících akcí',
          'Účast hráčů — Jdu / Nejdu s automatickým počítáním',
          'Platby — sledování zaplacení, výpočet částky na osobu',
          'QR kódy pro české bankovní převody (SPD formát s IBAN)',
          'Správa bankovních účtů v nastavení',
          'Rozdělení do týmů s náhodným zamícháním',
          'Označení vítězného týmu',
          'Fotografie hráčů s nahráváním a náhledem',
          'Statistiky — docházka, platby, žebříček, duo statistiky, odznaky',
          'Banner s upozorněním na nezaplacené události',
          'Responzivní design pro desktop i mobil',
        ],
      },
      {
        icon: <Zap size={16} />,
        title: 'Technologie',
        items: [
          'React 19 + TypeScript + Tailwind CSS',
          'Vercel Serverless Functions + Upstash Redis',
          'Vite build systém s hot reload',
          'Vitest + React Testing Library',
        ],
      },
    ],
  },
];

export const ReleaseNotesPage: React.FC<ReleaseNotesPageProps> = ({ onClose }) => {
  return (
    <div className="relative max-w-4xl mx-auto w-full">
      {/* Header (desktop only; MobileHeader shows title + back on mobile) */}
      <div className="hidden md:flex items-center gap-3 mb-6">
        <button
          type="button"
          onClick={onClose}
          className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white glass-pill-control rounded-xl transition-all cursor-pointer"
          title="Zavřít"
        >
          <ArrowLeft size={20} />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Sparkles size={24} className="text-amber-500" />
            Seznam změn
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Co je nového v Sport Plánovači
          </p>
        </div>
      </div>

      {/* Timeline */}
      <div className="space-y-8">
        {versions.map((release, idx) => (
          <div key={release.version} className="relative">
            {/* Version badge */}
            <div className="flex items-center gap-3 mb-4">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-bold ${
                  idx === 0
                    ? 'bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                v{release.version}
              </span>
              <span className="text-sm text-slate-400 dark:text-slate-500">{release.date}</span>
              {idx === 0 && (
                <span className="text-[10px] uppercase tracking-wider font-bold text-green-600 dark:text-green-300 bg-green-50 dark:bg-green-950/60 px-2 py-0.5 rounded-full">
                  Aktuální
                </span>
              )}
            </div>

            <h2 className="text-lg font-semibold text-slate-800 dark:text-slate-100 mb-3">
              {release.title}
            </h2>

            <div className="space-y-4">
              {release.changes.map((section, sIdx) => (
                <div key={sIdx} className="glass-surface rounded-2xl p-4">
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 mb-2">
                    <span className="text-blue-600 dark:text-blue-400">{section.icon}</span>
                    {section.title}
                  </h3>
                  <ul className="space-y-1.5">
                    {section.items.map((item, iIdx) => (
                      <li
                        key={iIdx}
                        className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300"
                      >
                        <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-slate-300 dark:bg-slate-600 shrink-0" />
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            {/* Divider between versions */}
            {idx < versions.length - 1 && (
              <div className="mt-8 border-t border-dashed border-slate-200 dark:border-white/10" />
            )}
          </div>
        ))}
      </div>

      {/* Footer */}
      <div className="mt-8 text-center text-xs text-slate-400 dark:text-slate-500 pb-4">
        Sport Plánovač — vytvořeno s ❤️ pro hráče
      </div>
    </div>
  );
};

