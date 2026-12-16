/**
 * =========================================================
 * SFV-X GAMES - Main JavaScript Engine — WORKSTREAM B v2
 * Base: overnight replacement games.js v2.1.0 (2026-11-28)
 * This file is v2 of that replacement. Apply by copying over
 * games/02-Games/games.js (same target path, same wiring:
 * sfvx-data.js must still load BEFORE this file).
 *
 * MERGED 2026-11-28 (coordinator): workstream A IP-language integration
 * applied on top — loadLanguage() cached-IP step + Arabic default,
 * setLanguage(language, explicit), init() async geo lookup. The
 * standalone games.js.patch.txt in ../ip-language/ is the audit trail;
 * do NOT apply it again on top of this file.
 *
 * WHAT CHANGED vs the overnight v2.1.0 (workstream B, 2026-11-28):
 *  1. SEARCH FIX — fuzzySearch rewritten: word-level matching on
 *     title/tags/category only (full description no longer fuzzy-matched,
 *     it can only weakly support a match), stricter threshold 0.65
 *     (was > 0.2), results SORTED by searchScore desc, 1-2 letter terms
 *     need exact/prefix word matches. See §6.
 *  2. SEARCH UI — debounced input (~200 ms), a visible results bar
 *     ("<label> — Showing X of Y games") so results never silently reuse
 *     the "Most Popular" header, and a load-race fix: a query typed while
 *     games.json is still fetching is re-applied after load.
 *  3. INFINITE SCROLL / VIEW ALL — "View All" (and sidebar Popular/New)
 *     now opens a paginated all-games view: 54 cards per batch, an
 *     IntersectionObserver sentinel (scroll-listener + "Load more" button
 *     fallback). Works with search and category filters too. The default
 *     8-card Popular / New sections are unchanged.
 *  4. STARS — verified in a jsdom harness (see README): the overnight
 *     window.handleStarClick exposure DOES work; kept as-is, plus a
 *     data-star/data-game-id hook and an in-place rating refresh so a star
 *     click no longer re-renders the whole grid (no scroll jump).
 *  5. POPULARITY CONSUMER — loads optional popularity-ranking.json
 *     (workstream D) with silent fallback; used as the sort key for Most
 *     Popular (plays desc, ranking desc, rating) and New Games
 *     (addedDates desc, ranking desc, file order). Works identically when
 *     the file is absent.
 *  6. CATEGORIES (stretch) — category bar is built from games.json data
 *     (Puzzle 740, Hypercasual 375, ... now appear; empty "strategy"
 *     disappears). Falls back to the old hardcoded 7 before data loads.
 *  7. DRIVE-BY P0 FIX (blocking verification) — showError() and
 *     getFeaturedGame() were called but never defined in the overnight
 *     file (ReferenceError on every load); minimal definitions added.
 * Test hook: window.__SFVX_TEST__ exposes search/batch/ranking helpers
 * for the jsdom harness. No UI effect.
 * =========================================================
 */

/** 
 * ========================================================= 
 * SFV-X GAMES - Main JavaScript Engine 
 * Version: 2.1.0 (Real ratings/plays/leaderboard/achievements/profile/house-ads)
 * - Real data layer: games/02-Games/sfvx-data.js (loaded BEFORE this file).
 * - Ratings are real: no fake 5.0 default; a game with no ratings shows that.
 * - Stars were broken live (handleStarClick was never on window); fixed here.
 * ========================================================= 
 * 
 * متوافق مع games.html المرسل من المستخدم. 
 * لا يحتاج إلى تغيير أسماء الـIDs أو الـclasses. 
 * 
 * الوظائف: 
 * - تحميل الألعاب من games.json 
 * - إنشاء بطاقات الألعاب 
 * - البحث الذكي Fuzzy Search 
 * - Levenshtein Distance 
 * - التصنيفات 
 * - المفضلة 
 * - الكشف التلقائي للغة الجهاز/المتصفح + 9 لغات 
 * - RTL للعربية 
 * - Dark / Light Theme 
 * - Sidebar 
 * - Random Game 
 * - Navigation 
 * - Hero 
 * - Statistics 
 * - LocalStorage 
 * - Real plays/ratings via SFVX (localStorage now, Supabase when configured)
 * - Leaderboard + Achievements + Profile (real, from activity)
 * - House-ads slot (own games only, no third-party ads)
 * - تشغيل game-player.html?id= 
 */ 
 
document.addEventListener("DOMContentLoaded", () => { 
    "use strict"; 
 
 /* ========================================================= 
    1. CONFIGURATION 
    ========================================================= */ 

    const CONFIG = { 
        GAMES_PER_PAGE: 8, 
        BATCH_SIZE: 54,
        SEARCH_DEBOUNCE_MS: 200,
        SEARCH_FUZZY_MIN: 0.65,
        RANKING_FILE: "popularity-ranking.json",
    PICKS_FILE: "sfvx-picks.json",
    PICKS_COUNT: 12,
    /* Batch 3 — the hero always shows THIS game (Paper Minecraft:
       rank 1 in popularity-ranking.json, direct evidence). Change the
       id to feature a different game. Empty string = fall back to
       getFeaturedGame() (most-played on this device / first in catalog). */
    FEATURED_GAME_ID: "76903",
        POPULAR_COUNT: 8, 

        STORAGE_KEY: "sfvx_games_data", 
        THEME_KEY: "sfvx_theme", 
        LANGUAGE_KEY: "sfvx_language", 
        FAVORITES_KEY: "sfvx_favorites", 
         PLAYS_KEY: "sfvx_play_counts",      
        RATINGS_KEY: "sfvx_game_ratings",  
        GAME_PLAYER_URL: "../game-player/game-player.html"
    }; 


/* ========================================================= 
    2. TRANSLATIONS 
    ========================================================= */ 

    const TRANSLATIONS = { 

        en: { 
            home: "Home", 
            games: "All Games", 
            videos: "Videos", 
            library: "My Library", 
            discover: "DISCOVER", 
            popular: "Popular", 
            newGames: "New Games", 
            favorites: "Favorites", 
            store: "Store", 
            news: "News", 
            online: "Online", 
            searchPlaceholder: "Search for a game...", 
            featuredLabel: "✦ FEATURED GAME", 
            heroTitle: "The world of games", 
            heroTitleStrong: "starts here", 
            heroDescription: "Discover a new collection of games and get ready for your next gaming experience.", 
            playNow: "Play now",     sfvxPicks: "SFV-X Picks",     sfvxPicksNote: "Hand-picked by us — not ranked by play counts",     heroFeaturedLabel: "Featured game",     allGames: "All Games", 
            details: "Details", 
            randomGame: "Random", 
            gameCategories: "Game Categories", 
            all: "All", 
            action: "Action", 
            adventure: "Adventure", 
            racing: "Racing", 
            sports: "Sports", 
            strategy: "Strategy", 
            arcade: "Arcade", 
            mostPopular: "Most Popular", 
            newGamesTitle: "New Games", 
            viewAll: "View All", 
            noGamesFound: "No games found", 
            tryDifferentGame: "Try searching for a different game or browse our categories.", 
            showAllGames: "Show All Games", 
            totalGames: "Total Games", 
            categories: "Categories", 
            recent: "Recent", 
            random: "Random Game", 
            leaderboard: "Leaderboard", 
            achievements: "Achievements", 
            homeHeading: "MAIN", 
            closeMenu: "Close menu", 
            openMenu: "Open menu", 
            changeLanguage: "Change language", 
            clearSearch: "Clear search", 
            notifications: "Notifications", 
            play: "Play", 
            errorTitle: "Error", 
            loadError: "Failed to load games. Please refresh the page.", 
            noFavorites: "No favorite games yet.", 
            profile: "Guest",
            searchResults: "Search results",
            showingCount: "Showing {shown} of {total} games",
            allGamesTitle: "All Games",
            loadMore: "Load more",
            loadMoreRemaining: "Load more ({remaining} left)",
            backToBrowse: "← Back to all games",
            puzzle: "Puzzle",
            hypercasual: "Hypercasual",
            shooting: "Shooting",
            clicker: "Clicker",
            girls: "Girls",
            stickman: "Stickman",
            boys: "Boys",
            multiplayer: "Multiplayer",
            cooking: "Cooking",
            soccer: "Soccer",
            io: ".IO",
            twoPlayer: "2 Player",
            threeD: "3D"
        }, 

        ar: { 
            home: "الرئيسية", 
            games: "كل الألعاب", 
            videos: "الفيديوهات", 
            library: "مكتبتي", 
            discover: "استكشف", 
            popular: "الأكثر شعبية", 
            newGames: "ألعاب جديدة", 
            favorites: "المفضلة", 
            store: "المتجر", 
            news: "الأخبار", 
            online: "متصل", 
            searchPlaceholder: "ابحث عن لعبة...", 
            featuredLabel: "✦ لعبة مميزة", 
            heroTitle: "عالم الألعاب", 
            heroTitleStrong: "يبدأ هنا", 
            heroDescription: "اكتشف مجموعة جديدة من الألعاب واستعد لتجربة ألعابك القادمة.", 
            playNow: "شغل الآن",    sfvxPicks: "اختيارات SFV-X",    sfvxPicksNote: "ألعاب اخترناها بإيد — مش ترتيب حسب عدد اللعب",    heroFeaturedLabel: "اللعبة المميزة",    allGames: "كل الألعاب", 
            details: "التفاصيل", 
            randomGame: "عشوائي", 
            gameCategories: "تصنيفات الألعاب", 
            all: "الكل", 
            action: "أكشن", 
            adventure: "مغامرات", 
            racing: "سباقات", 
            sports: "رياضة", 
            strategy: "استراتيجية", 
            arcade: "أركيد", 
            mostPopular: "الأكثر شعبية", 
            newGamesTitle: "ألعاب جديدة", 
            viewAll: "عرض الكل", 
            noGamesFound: "لا توجد ألعاب", 
            tryDifferentGame: "حاول البحث عن لعبة مختلفة أو تصفح التصنيفات.", 
            showAllGames: "عرض كل الألعاب", 
            totalGames: "إجمالي الألعاب", 
            categories: "التصنيفات", 
            recent: "المشاهدة مؤخراً", 
            random: "لعبة عشوائية", 
            leaderboard: "لوحة المتصدرين", 
            achievements: "الإنجازات", 
            homeHeading: "الرئيسية", 
            closeMenu: "إغلاق القائمة", 
            openMenu: "فتح القائمة", 
            changeLanguage: "تغيير اللغة", 
            clearSearch: "مسح البحث", 
            notifications: "الإشعارات", 
            play: "شغل", 
            errorTitle: "خطأ", 
            loadError: "فشل تحميل الألعاب. حاول تحديث الصفحة.", 
            noFavorites: "لا توجد ألعاب مفضلة حتى الآن.", 
            profile: "زائر",
            searchResults: "نتائج البحث",
            showingCount: "عرض {shown} من {total} لعبة",
            allGamesTitle: "كل الألعاب",
            loadMore: "عرض المزيد",
            loadMoreRemaining: "عرض المزيد ({remaining} متبقية)",
            backToBrowse: "← العودة لكل الألعاب",
            puzzle: "ألغاز",
            hypercasual: "خفيفة وسريعة",
            shooting: "تصويب",
            clicker: "نقر",
            girls: "بنات",
            stickman: "ستيكمان",
            boys: "أولاد",
            multiplayer: "جماعية",
            cooking: "طبخ",
            soccer: "كرة قدم",
            io: ".IO",
            twoPlayer: "لاعبان",
            threeD: "ثلاثية الأبعاد"
        }, 

        es: { 
            home: "Inicio", 
            games: "Todos los juegos", 
            videos: "Videos", 
            library: "Mi Biblioteca", 
            discover: "DESCUBRIR", 
            popular: "Populares", 
            newGames: "Nuevos Juegos", 
            favorites: "Favoritos", 
            store: "Tienda", 
            news: "Noticias", 
            online: "En línea", 
            searchPlaceholder: "Buscar un juego...", 
            featuredLabel: "✦ JUEGO DESTACADO", 
            heroTitle: "El mundo de los juegos", 
            heroTitleStrong: "comienza aquí", 
            heroDescription: "Descubre una nueva colección de juegos y prepárate para tu próxima experiencia.", 
            playNow: "Jugar Ahora", 
            details: "Detalles", 
            randomGame: "Aleatorio", 
            gameCategories: "Categorías de Juegos", 
            all: "Todos", 
            action: "Acción", 
            adventure: "Aventura", 
            racing: "Carreras", 
            sports: "Deportes", 
            strategy: "Estrategia", 
            arcade: "Arcade", 
            mostPopular: "Más Populares", 
            newGamesTitle: "Nuevos Juegos", 
            viewAll: "Ver Todos", 
            noGamesFound: "No se encontraron juegos", 
            tryDifferentGame: "Intenta buscar un juego diferente o explora nuestras categorías.", 
            showAllGames: "Mostrar Todos los Juegos", 
            totalGames: "Total de Juegos", 
            categories: "Categorías", 
            recent: "Recientes", 
            random: "Juego Aleatorio", 
            leaderboard: "Tabla de Clasificación", 
            achievements: "Logros", 
            homeHeading: "PRINCIPAL", 
            closeMenu: "Cerrar menú", 
            openMenu: "Abrir menú", 
            changeLanguage: "Cambiar idioma", 
            clearSearch: "Limpiar búsqueda", 
            notifications: "Notificaciones", 
            play: "Jugar", 
            errorTitle: "Error", 
            loadError: "No se pudieron cargar los juegos.", 
            noFavorites: "Aún no tienes juegos favoritos.", 
            profile: "Invitado" 
        }, 

        fr: { 
            home: "Accueil", 
            games: "Tous les jeux", 
            videos: "Vidéos", 
            library: "Ma Bibliothèque", 
            discover: "DÉCOUVRIR", 
            popular: "Populaires", 
            newGames: "Nouveaux Jeux", 
            favorites: "Favoris", 
            store: "Magasin", 
            news: "Actualités", 
            online: "En ligne", 
            searchPlaceholder: "Rechercher un jeu...", 
            featuredLabel: "✦ JEU EN VEDETTE", 
            heroTitle: "Le monde des jeux", 
            heroTitleStrong: "commence ici", 
            heroDescription: "Découvrez une nouvelle collection de jeux et préparez-vous pour votre prochaine expérience.", 
            playNow: "Jouer Maintenant", 
            details: "Détails", 
            randomGame: "Aléatoire", 
            gameCategories: "Catégories de Jeux", 
            all: "Tous", 
            action: "Action", 
            adventure: "Aventure", 
            racing: "Course", 
            sports: "Sport", 
            strategy: "Stratégie", 
            arcade: "Arcade", 
            mostPopular: "Les Plus Populaires", 
            newGamesTitle: "Nouveaux Jeux", 
            viewAll: "Voir Tout", 
            noGamesFound: "Aucun jeu trouvé", 
            tryDifferentGame: "Essayez de rechercher un jeu différent ou parcourez nos catégories.", 
            showAllGames: "Afficher Tous les Jeux", 
            totalGames: "Total des Jeux", 
            categories: "Catégories", 
            recent: "Récents", 
            random: "Jeu Aléatoire", 
            leaderboard: "Classement", 
            achievements: "Succès", 
            homeHeading: "PRINCIPAL", 
            closeMenu: "Fermer le menu", 
            openMenu: "Ouvrir le menu", 
            changeLanguage: "Changer de langue", 
            clearSearch: "Effacer la recherche", 
            notifications: "Notifications", 
            play: "Jouer", 
            errorTitle: "Erreur", 
            loadError: "Impossible de charger les jeux.", 
            noFavorites: "Aucun jeu favori pour le moment.", 
            profile: "Invité" 
        }, 

        de: { 
            home: "Startseite", 
            games: "Alle Spiele", 
            videos: "Videos", 
            library: "Meine Bibliothek", 
            discover: "ENTDECKEN", 
            popular: "Beliebt", 
            newGames: "Neue Spiele", 
            favorites: "Favoriten", 
            store: "Shop", 
            news: "Neuigkeiten", 
            online: "Online", 
            searchPlaceholder: "Nach einem Spiel suchen...", 
            featuredLabel: "✦ EMPFOHLENES SPIEL", 
            heroTitle: "Die Welt der Spiele", 
            heroTitleStrong: "beginnt hier", 
            heroDescription: "Entdecke eine neue Sammlung von Spielen und bereite dich auf dein nächstes Spielerlebnis vor.", 
            playNow: "Jetzt Spielen", 
            details: "Details", 
            randomGame: "Zufall", 
            gameCategories: "Spielkategorien", 
            all: "Alle", 
            action: "Aktion", 
            adventure: "Abenteuer", 
            racing: "Rennen", 
            sports: "Sport", 
            strategy: "Strategie", 
            arcade: "Arcade", 
            mostPopular: "Am Beliebtesten", 
            newGamesTitle: "Neue Spiele", 
            viewAll: "Alle Anzeigen", 
            noGamesFound: "Keine Spiele gefunden", 
            tryDifferentGame: "Versuche ein anderes Spiel zu suchen oder durchstöbere unsere Kategorien.", 
            showAllGames: "Alle Spiele Anzeigen", 
            totalGames: "Spiele insgesamt", 
            categories: "Kategorien", 
            recent: "Kürzlich", 
            random: "Zufälliges Spiel", 
            leaderboard: "Bestenliste", 
            achievements: "Errungenschaften", 
            homeHeading: "HAUPT", 
            closeMenu: "Menü schließen", 
            openMenu: "Menü öffnen", 
            changeLanguage: "Sprache ändern", 
            clearSearch: "Suche löschen", 
            notifications: "Benachrichtigungen", 
            play: "Spielen", 
            errorTitle: "Fehler", 
            loadError: "Spiele konnten nicht geladen werden.", 
            noFavorites: "Noch keine Favoriten.", 
            profile: "Gast" 
        }, 

        pt: { 
            home: "Início", 
            games: "Todos os Jogos", 
            videos: "Vídeos", 
            library: "Minha Biblioteca", 
            discover: "DESCOBRIR", 
            popular: "Populares", 
            newGames: "Novos Jogos", 
            favorites: "Favoritos", 
            store: "Loja", 
            news: "Notícias", 
            online: "Online", 
            searchPlaceholder: "Pesquisar um jogo...", 
            featuredLabel: "✦ JOGO EM DESTAQUE", 
            heroTitle: "O mundo dos jogos", 
            heroTitleStrong: "começa aqui", 
            heroDescription: "Descubra uma nova coleção de jogos e prepare-se para sua próxima experiência.", 
            playNow: "Jogar Agora", 
            details: "Detalhes", 
            randomGame: "Aleatório", 
            gameCategories: "Categorias de Jogos", 
            all: "Todos", 
            action: "Ação", 
            adventure: "Aventura", 
            racing: "Corrida", 
            sports: "Esportes", 
            strategy: "Estratégia", 
            arcade: "Arcade", 
            mostPopular: "Mais Populares", 
            newGamesTitle: "Novos Jogos", 
            viewAll: "Ver Todos", 
            noGamesFound: "Nenhum jogo encontrado", 
            tryDifferentGame: "Tente pesquisar um jogo diferente ou navegue por nossas categorias.", 
            showAllGames: "Mostrar Todos os Jogos", 
            totalGames: "Total de Jogos", 
            categories: "Categorias", 
            recent: "Recentes", 
            random: "Jogo Aleatório", 
            leaderboard: "Classificação", 
            achievements: "Conquistas", 
            homeHeading: "PRINCIPAL", 
            closeMenu: "Fechar menu", 
            openMenu: "Abrir menu", 
            changeLanguage: "Alterar idioma", 
            clearSearch: "Limpar pesquisa", 
            notifications: "Notificações", 
            play: "Jogar", 
            errorTitle: "Erro", 
            loadError: "Falha ao carregar os jogos.", 
            noFavorites: "Nenhum jogo favorito ainda.", 
            profile: "Convidado" 
        }, 

        ru: { 
            home: "Главная", 
            games: "Все игры", 
            videos: "Видео", 
            library: "Моя библиотека", 
            discover: "ОТКРЫТЬ", 
            popular: "Популярные", 
            newGames: "Новые игры", 
            favorites: "Избранное", 
            store: "Магазин", 
            news: "Новости", 
            online: "Онлайн", 
            searchPlaceholder: "Поиск игры...", 
            featuredLabel: "✦ РЕКОМЕНДУЕМАЯ ИГРА", 
            heroTitle: "Мир игр", 
            heroTitleStrong: "начинается здесь", 
            heroDescription: "Откройте новую коллекцию игр и приготовьтесь к следующему игровому опыту.", 
            playNow: "Играть Сейчас", 
            details: "Подробнее", 
            randomGame: "Случайная", 
            gameCategories: "Категории игр", 
            all: "Все", 
            action: "Экшн", 
            adventure: "Приключения", 
            racing: "Гонки", 
            sports: "Спорт", 
            strategy: "Стратегия", 
            arcade: "Аркада", 
            mostPopular: "Самые популярные", 
            newGamesTitle: "Новые игры", 
            viewAll: "Показать все", 
            noGamesFound: "Игры не найдены", 
            tryDifferentGame: "Попробуйте поискать другую игру или просмотрите наши категории.", 
            showAllGames: "Показать все игры", 
            totalGames: "Всего игр", 
            categories: "Категории", 
            recent: "Недавние", 
            random: "Случайная игра", 
            leaderboard: "Таблица лидеров", 
            achievements: "Достижения", 
            homeHeading: "ГЛАВНОЕ", 
            closeMenu: "Закрыть меню", 
            openMenu: "Открыть меню", 
            changeLanguage: "Изменить язык", 
            clearSearch: "Очистить поиск", 
            notifications: "Уведомления", 
            play: "Играть", 
            errorTitle: "Ошибка", 
            loadError: "Не удалось загрузить игры.", 
            noFavorites: "Избранных игр пока нет.", 
            profile: "Гость" 
        }, 

        tr: { 
            home: "Ana Sayfa", 
            games: "Tüm Oyunlar", 
            videos: "Videolar", 
            library: "Kitaplığım", 
            discover: "KEŞFET", 
            popular: "Popüler", 
            newGames: "Yeni Oyunlar", 
            favorites: "Favoriler", 
            store: "Mağaza", 
            news: "Haberler", 
            online: "Çevrimiçi", 
            searchPlaceholder: "Oyun ara...", 
            featuredLabel: "✦ ÖNE ÇIKAN OYUN", 
            heroTitle: "Oyun dünyası", 
            heroTitleStrong: "burada başlıyor", 
            heroDescription: "Yeni bir oyun koleksiyonu keşfedin و bir sonraki oyun deneyiminize hazırlanın.", 
            playNow: "Şimdi Oyna", 
            details: "Detaylar", 
            randomGame: "Rastgele", 
            gameCategories: "Oyun Kategorileri", 
            all: "Tümü", 
            action: "Aksiyon", 
            adventure: "Macera", 
            racing: "Yarış", 
            sports: "Spor", 
            strategy: "Strateji", 
            arcade: "Arcade", 
            mostPopular: "En Popüler", 
            newGamesTitle: "Yeni Oyunlar", 
            viewAll: "Tümünü Gör", 
            noGamesFound: "Oyun bulunamadı", 
            tryDifferentGame: "Farklı bir oyun aramayı deneyin veya kategorilerimize göz atın.", 
            showAllGames: "Tüm Oyunları Göster", 
            totalGames: "Toplam Oyun", 
            categories: "Kategoriler", 
            recent: "Son", 
            random: "Rastgele Oyun", 
            leaderboard: "Sıralama", 
            achievements: "Başarımlar", 
            homeHeading: "ANA", 
            closeMenu: "Menüyü kapat", 
            openMenu: "Menüyü aç", 
            changeLanguage: "Dili değiştir", 
            clearSearch: "Aramayı temizle", 
            notifications: "Bildirimler", 
            play: "Oyna", 
            errorTitle: "Hata", 
            loadError: "Oyunlar yüklenemedi.", 
            noFavorites: "Henüz favori oyun yok.", 
            profile: "Misafir" 
        }, 

        zh: { 
            home: "首页", 
            games: "所有游戏", 
            videos: "视频", 
            library: "我的库", 
            discover: "发现", 
            popular: "热门", 
            newGames: "新游戏", 
            favorites: "收藏", 
            store: "商店", 
            news: "新闻", 
            online: "在线", 
            searchPlaceholder: "搜索游戏...", 
            featuredLabel: "✦ 精选游戏", 
            heroTitle: "游戏世界", 
            heroTitleStrong: "从这里开始", 
            heroDescription: "发现新的游戏系列，为您的下一次游戏体验做好准备。", 
            playNow: "立即玩", 
            details: "详情", 
            randomGame: "随机", 
            gameCategories: "游戏分类", 
            all: "全部", 
            action: "动作", 
            adventure: "冒险", 
            racing: "赛车", 
            sports: "体育", 
            strategy: "策略", 
            arcade: "街机", 
            mostPopular: "最受欢迎", 
            newGamesTitle: "新游戏", 
            viewAll: "查看全部", 
            noGamesFound: "未找到游戏", 
            tryDifferentGame: "尝试搜索不同的游戏或浏览我们的分类。", 
            showAllGames: "显示所有游戏", 
            totalGames: "游戏总数", 
            categories: "分类", 
            recent: "最近", 
            random: "随机游戏", 
            leaderboard: "排行榜", 
            achievements: "成就", 
            homeHeading: "主要", 
            closeMenu: "关闭菜单", 
            openMenu: "打开菜单", 
            changeLanguage: "更换语言", 
            clearSearch: "清除搜索", 
            notifications: "通知", 
            play: "玩", 
            errorTitle: "错误", 
            loadError: "游戏加载失败。", 
            noFavorites: "暂无收藏游戏。", 
            profile: "访客" 
        } 
    };
   /* ========================================================= 
    3. STATE 
    ========================================================= */ 

    const state = { 
        allGames: [], 
        filteredGames: [], 
        currentCategory: "all", 
        searchQuery: "", 
        currentLanguage: "en", 
        favorites: [], 
        theme: "dark", 
        isSidebarOpen: false, 
        isSearching: false,
        gamesLoaded: false,
        view: "default",
        ranking: { loaded: false, scores: {}, addedDates: {} },
        batch: { list: [], rendered: 0, observer: null, scrollHandler: null },
        _ratingOnlyRefresh: false
    }; 


/* ========================================================= 
    4. DOM REFERENCES 
    ========================================================= */ 

    const DOM = { 
        app: document.getElementById("gamesApp"), 
        popularGrid: document.getElementById("popularGamesGrid"), 
        newGrid: document.getElementById("newGamesGrid"), 
        searchForm: document.getElementById("gamesSearchForm"), 
        searchInput: document.getElementById("gamesSearchInput"), 
        clearSearch: document.getElementById("clearSearch"), 
        searchEmpty: document.getElementById("searchEmpty"), 
        resetSearchBtn: document.getElementById("resetSearchBtn"), 
        categoriesList: document.getElementById("categoriesList"), 
        sidebar: document.getElementById("gamesSidebar"), 
        sidebarOverlay: document.getElementById("sidebarOverlay"), 
        menuButton: document.getElementById("menuButton"), 
        sidebarClose: document.getElementById("sidebarClose"), 
        languageButton: document.getElementById("languageButton"), 
        languageDropdown: document.getElementById("languageDropdown"), 
        languageCurrent: document.getElementById("languageCurrent"), 
        languageOptions: document.querySelectorAll(".language-option"), 
        themeToggle: document.getElementById("themeToggle"), 
        themeIcon: document.querySelector(".theme-icon"), 
        heroPlayButton: document.getElementById("heroPlayButton"), 
        heroInfoButton: document.getElementById("heroInfoButton"), 
        heroRandomButton: document.getElementById("heroRandomButton"), 
        totalGamesCount: document.getElementById("totalGamesCount"), 
        categoriesCount: document.getElementById("categoriesCount"), 
        newGamesCount: document.getElementById("newGamesCount"), 
        favoritesBadge: document.getElementById("favoritesBadge"), 
        randomGameLink: document.getElementById("randomGameLink"), 
        profileButton: document.getElementById("profileButton"), 
        newGamesSection: document.getElementById("newGamesSection"), 
        featuredGame: document.getElementById("featuredGame"),
        resultsBar: document.getElementById("searchResultsBar"),
        resultsBarText: document.getElementById("searchResultsText"),
        backToBrowseBtn: document.getElementById("backToBrowseBtn")
    }; 


/* ========================================================= 
    5. UTILITY 
    ========================================================= */ 

    function escapeHTML(value) { 
        if (value === null || value === undefined) { 
            return ""; 
        } 
        return String(value) 
            .replace(/&/g, "&amp;") 
            .replace(/</g, "&lt;") 
            .replace(/>/g, "&gt;") 
            .replace(/"/g, "&quot;") 
            .replace(/'/g, "&#039;"); 
    } 

    function translate(key) { 
        const language = TRANSLATIONS[state.currentLanguage] || TRANSLATIONS.en; 
        return language[key] !== undefined ? language[key] : TRANSLATIONS.en[key] || key; 
    } 


/* ========================================================= 
    6. LEVENSHTEIN & FUZZY SEARCH 
    ========================================================= */ 

    function levenshteinDistance(a, b) { 
        a = String(a || "").toLowerCase(); 
        b = String(b || "").toLowerCase(); 
        if (a === b) return 0; 
        if (!a.length) return b.length; 
        if (!b.length) return a.length; 

        const previous = Array.from({ length: b.length + 1 }, (_, index) => index); 

        for (let i = 1; i <= a.length; i++) { 
            const current = [i]; 
            for (let j = 1; j <= b.length; j++) { 
                const insert = current[j - 1] + 1; 
                const remove = previous[j] + 1; 
                const replace = previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1); 
                current[j] = Math.min(insert, remove, replace); 
            } 
            previous.splice(0, previous.length, ...current); 
        } 
        return previous[b.length]; 
    } 

    /* ---------------------------------------------------------
       WORKSTREAM B v2 — SEARCH (replaces the overnight fuzzySearch).
       Why the old one failed (inspection §2): threshold > 0.2 on a
       whole-string Levenshtein let ANY 5-7 letter title score > 0.2
       ("Crakko" 0.5, "Paletto" 0.286), a substring anywhere in the
       ~400-char description scored 0.95, and results were never sorted.
       "Cargo" therefore returned 171 games, unsorted, in file order.
       New rules:
       - Matching is WORD-level. The query is split into terms; each term
         is scored against each WORD of title / tags / category.
         Exact word = 1, word starting with the term = 0.98,
         word containing the term (term >= 3 letters) = 0.95,
         otherwise Levenshtein similarity on that word.
       - 1-letter terms need an EXACT word match (a prefix rule would
         match every word starting with that letter — "a" alone matched
         1,261 games in testing); 2-letter terms get exact/prefix only,
         no mid-word substring and no Levenshtein.
       - The full description is NEVER fuzzy-matched. A description
         substring can only add a weak 0.45 support score — it can never
         create a match on its own (old bug: "cargo" in a description
         scored 0.95 and matched "US Army Truck Driving").
       - Field weights: title 1.0, tags 0.9, category 0.85.
       - Keep a game only if mean term score >= SEARCH_FUZZY_MIN (0.65)
         AND every term scores >= 0.55 (so "cargo truck" needs both words).
         0.65 (not 0.6): measured on the real catalogue, 0.6 still admits
         3-letter near-misses — e.g. word "car" vs term "cargo" is exactly
         0.60 — while 1-edit typos on 4-5 letter words score 0.75-0.80,
         so real typo tolerance survives.
       - Results are SORTED by searchScore desc, then real plays desc,
         then title — best match first.
       --------------------------------------------------------- */
    function normalizeSearchText(value) {
        return String(value || "").toLowerCase().replace(/[\u2019']/g, "'").trim();
    }

    function splitSearchWords(text) {
        return String(text || "").toLowerCase().split(/[^a-z0-9\u0600-\u06ff]+/).filter(Boolean);
    }

    function wordSimilarity(term, word) {
        if (!term || !word) return 0;
        if (term === word) return 1;
        // 1-letter terms: exact word only. A prefix rule here would match
        // every word starting with that letter ("a" -> 1,261 games).
        if (term.length === 1) return 0;
        if (word.startsWith(term)) return 0.98;
        if (term.length >= 3 && word.includes(term)) return 0.95;
        if (term.length < 3) return 0;
        const distance = levenshteinDistance(term, word);
        const maxLength = Math.max(term.length, word.length);
        return maxLength ? 1 - distance / maxLength : 0;
    }

    function fieldWordScore(term, text) {
        const words = splitSearchWords(text);
        let best = 0;
        words.forEach(word => {
            const score = wordSimilarity(term, word);
            if (score > best) best = score;
        });
        return best;
    }

    function fuzzySearch(query, games) {
        if (!query || !query.trim()) return games;
        const terms = normalizeSearchText(query).split(/\s+/).filter(Boolean);
        if (!terms.length) return games;
        const minScore = CONFIG.SEARCH_FUZZY_MIN;

        return games.map(game => {
            const title = game.title || "";
            const category = game.category || "";
            const tags = game.tags || "";
            const description = game.description || "";

            const termScores = terms.map(term => {
                const titleScore = fieldWordScore(term, title);
                const tagsScore = fieldWordScore(term, tags) * 0.9;
                const categoryScore = fieldWordScore(term, category) * 0.85;
                const descWords = splitSearchWords(description);
                const descScore = (term.length >= 3 && descWords.some(word => word.includes(term))) ? 0.45 : 0;
                return Math.max(titleScore, tagsScore, categoryScore, descScore);
            });

            const mean = termScores.reduce((a, b) => a + b, 0) / termScores.length;
            const worst = Math.min.apply(null, termScores);
            return { ...game, searchScore: mean, _worstTermScore: worst };
        }).filter(game => game.searchScore >= minScore && game._worstTermScore >= 0.55)
          .sort((a, b) => (b.searchScore - a.searchScore)
              || (getGamePlays(b.id) - getGamePlays(a.id))
              || String(a.title || "").localeCompare(String(b.title || "")))
          .map(game => {
              const copy = { ...game };
              delete copy._worstTermScore;
              return copy;
          });
    }

    /* Debounce helper for the search input (see setupEventListeners). */
    let searchDebounceTimer = null;
    function debouncedHandleSearch(value) {
        if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
        searchDebounceTimer = setTimeout(() => {
            searchDebounceTimer = null;
            handleSearch(value);
        }, CONFIG.SEARCH_DEBOUNCE_MS);
    }
   /* ========================================================= 
    7. DATA LOADING 
    ========================================================= */ 
    /* Batch 3 — catalog cache. First open downloads games.json (~2MB) once    and stores it in the Cache API; later opens read it from cache (0 bytes).    Falls back to a plain network fetch when Cache API is unavailable or    the cached copy is corrupt. Bump the version to force a fresh download. */ const CATALOG_CACHE_NAME = "sfvx-catalog-v1";  async function loadCatalogCached(url) {     try {         if ("caches" in window) {             const cache = await caches.open(CATALOG_CACHE_NAME);             const hit = await cache.match(url);             if (hit) {                 const cached = await hit.clone().json();                 if (Array.isArray(cached) || (cached && Array.isArray(cached.games))) {                     return cached;                 }                 await cache.delete(url); /* corrupt copy: drop it, fetch fresh */             }             const response = await fetch(url, { cache: "no-cache" });             if (!response.ok) throw new Error("Failed to load games.json (" + response.status + ")");             await cache.put(url, response.clone());             return response.json();         }     } catch (error) {         console.warn("SFV-X catalog cache miss, fetching from network:", error);     }     const response = await fetch(url, { cache: "no-cache" });     if (!response.ok) throw new Error("Failed to load games.json (" + response.status + ")");     return response.json(); }  async function loadGames() {
        try {
            /* جديد (Batch 3): cached catalog — see loadCatalogCached above. */        const data = await loadCatalogCached("games.json");

            if (!Array.isArray(data)) {
                throw new Error("games.json must contain an array.");
            }

            state.allGames = data.filter(Boolean);
            state.filteredGames = [...state.allGames];
            state.gamesLoaded = true;

            updateStats();
            renderCategories();
            // LOAD-RACE FIX (inspection §2, P1): if the visitor already typed
            // a query, picked a category, or opened View All while the ~2 MB
            // games.json was still fetching, re-apply that view instead of
            // blindly re-rendering the default sections (which used to wipe
            // the search view while the query text stayed in the box).
            // Favorites/Recent opened mid-fetch have no query/category, so
            // they are just re-rendered as-is via renderMain().
            const hasPendingView = state.searchQuery.trim()
                || state.currentCategory !== "all"
                || state.view === "all-popular" || state.view === "all-new";
            if (hasPendingView) {
                applyFilters();
            } else if (state.view === "filtered") {
                renderMain();
            } else {
                renderPopularGames();
                renderNewGames();
            }
            updateHero();
            renderFavoritesBadge();

            console.log(`SFV-X Games loaded successfully: ${state.allGames.length} games`);
            return state.allGames;

        } catch (error) {
            console.error("SFV-X Games loading error:", error);
            showError(translate("loadError"));
            return [];
        }
    }

    /* ---------------------------------------------------------
       WORKSTREAM B v2 — DRIVE-BY P0 FIX.
       The overnight file CALLED showError() (loadGames catch) and
       getFeaturedGame() (updateHero, hero buttons) but defined
       NEITHER, so every load threw a ReferenceError inside the try,
       the catch then threw a second ReferenceError from showError,
       and the hero buttons were dead. Minimal definitions:
       --------------------------------------------------------- */
    function showError(message) {
        console.error("SFV-X Games error:", message);
        const grid = DOM.popularGrid;
        if (!grid) return;
        grid.innerHTML = `
                <div class="search-empty" style="grid-column:1/-1;">
                    <div class="empty-icon">⚠️</div>
                    <h2>${escapeHTML(translate("errorTitle"))}</h2>
                    <p>${escapeHTML(message || translate("loadError"))}</p>
                </div>
            `;
    }

    function getFeaturedGame() {
        if (!state.allGames.length) return null;
        const ranked = [...state.allGames].sort((a, b) => getGamePlays(b.id) - getGamePlays(a.id));
        return ranked[0] || state.allGames[0];
    }

    /* ---------------------------------------------------------
       WORKSTREAM B v2 — POPULARITY-RANKING CONSUMER (workstream D).
       Shared schema (do not change):
         {"version":1,"generated":"2026-11-28",
          "ranked":[{"id":"83169","rank":1,"score":100,"evidence":"..."}],
          "addedDates":{"83169":"2024-03-02"}}
       The file is OPTIONAL: fetch() failure / 404 / bad JSON all fail
       silently and every consumer falls back to the overnight behaviour
       (plays, then rating, then file order). Nothing here throws.
       --------------------------------------------------------- */
    async function loadPopularityRanking() {
        try {
            const response = await fetch(CONFIG.RANKING_FILE, { cache: "no-cache" });
            if (!response.ok) return false;
            const data = await response.json();
            if (!data || !Array.isArray(data.ranked)) return false;
            const scores = {};
            const addedDates = {};
            data.ranked.forEach(item => {
                if (item && item.id !== undefined && item.id !== null) {
                    scores[String(item.id)] = Number(item.score) || 0;
                }
            });
            if (data.addedDates && typeof data.addedDates === "object") {
                Object.keys(data.addedDates).forEach(id => {
                    addedDates[String(id)] = String(data.addedDates[id]);
                });
            }
            state.ranking = { loaded: true, scores, addedDates };
            console.log(`SFV-X popularity ranking loaded: ${Object.keys(scores).length} ranked games`);
            return true;
        } catch (error) {
            return false;
        }
    }

    /* Batch 3 — SFV-X PICKS. Optional file like the ranking file:
   fetch failure / 404 / bad JSON fails silently and the section
   simply stays hidden. Picks are editorial (hand-picked), never
   labelled "most played". */
async function loadPicks() {
    try {
        const response = await fetch(CONFIG.PICKS_FILE, { cache: "no-cache" });
        if (!response.ok) return false;
        const data = await response.json();
        if (!data || !Array.isArray(data.picks)) return false;
        state.picks = data.picks.filter(p => p && p.id !== undefined && p.id !== null);
        return state.picks.length > 0;
    } catch (error) {
        return false;
    }
}

function renderPicks() {
    const grid = document.getElementById("picksGamesGrid");
    const section = document.getElementById("picksSection");
    if (!grid || !section) return;
    if (!state.picks || !state.picks.length) { section.style.display = "none"; return; }
    const games = state.picks
        .map(p => state.allGames.find(g => String(g.id) === String(p.id)))
        .filter(Boolean);
    if (!games.length) { section.style.display = "none"; return; }
    section.style.display = "";
    renderGames(grid, games.slice(0, CONFIG.PICKS_COUNT));
}

function getRankingScore(id) {
        const score = state.ranking.scores[String(id)];
        return typeof score === "number" ? score : 0;
    }

    function getAddedDateForGame(game) {
        const fromRanking = state.ranking.addedDates[String(game.id)];
        if (fromRanking) return fromRanking;
        return game.added || "";
    }

    function gameAddedTime(game) {
        const date = getAddedDateForGame(game);
        return date ? Date.parse(date) : 0;
    }

    /* Full-catalogue orderings (the 8-card sections slice the top 8;
       the View All view paginates the whole list). */
    function sortedPopularList() {
        return [...state.allGames].sort((a, b) => {
            const playsA = getGamePlays(a.id);
            const playsB = getGamePlays(b.id);
            if (playsB !== playsA) return playsB - playsA;
            const rankA = getRankingScore(a.id);
            const rankB = getRankingScore(b.id);
            if (rankB !== rankA) return rankB - rankA;
            const rateA = getGameRating(a.id) || 0;
            const rateB = getGameRating(b.id) || 0;
            return rateB - rateA;
        });
    }

    function sortedNewList() {
        const withIndex = state.allGames.map((game, index) => ({ game, index }));
        return withIndex.sort((a, b) => {
            const dateA = gameAddedTime(a.game);
            const dateB = gameAddedTime(b.game);
            if (dateB !== dateA) return dateB - dateA;
            const rankA = getRankingScore(a.game.id);
            const rankB = getRankingScore(b.game.id);
            if (rankB !== rankA) return rankB - rankA;
            return b.index - a.index;
        }).map(item => item.game);
    }

    /* ========================================================= 
    7.5 USER INTERACTION (Plays & Ratings) 
    ========================================================= */ 

    /* Batch 3 — category interleave: round-robin by category AFTER
   sorting, so a row never shows eight puzzles in a row. Order inside
   each category is kept; only the mix changes. */
function interleaveCategories(list) {
    const groups = {};
    const order = [];
    list.forEach(game => {
        const cat = String(game.category || "").trim() || "other";
        if (!groups[cat]) { groups[cat] = []; order.push(cat); }
        groups[cat].push(game);
    });
    const out = [];
    let i = 0, added = true;
    while (added) {
        added = false;
        for (const cat of order) {
            if (groups[cat][i] !== undefined) { out.push(groups[cat][i]); added = true; }
        }
        i++;
    }
    return out;
}

function getGamePlays(id) {
        // Real count: backend total when sfvx-data.js has one cached, else this device.
        if (window.SFVX) return window.SFVX.getPlays(id);
        try {
            const counts = JSON.parse(localStorage.getItem(CONFIG.PLAYS_KEY)) || {};
            return Number(counts[id]) || 0;
        } catch (e) {
            return 0;
        }
    }

    function incrementGamePlays(id) {
        // One real play per click (SFVX dedupes per session, so the later
        // game-player.html load does not count the same click twice).
        if (window.SFVX) {
            const game = state.allGames.find(g => String(g.id) === String(id));
            window.SFVX.recordPlay(id, game ? {
                title: game.title, thumb: game.thumb || game.thumbnail || game.image || "",
                category: game.category || ""
            } : null);
            return;
        }
        try {
            let counts = JSON.parse(localStorage.getItem(CONFIG.PLAYS_KEY)) || {};
            counts[id] = (Number(counts[id]) || 0) + 1;
            localStorage.setItem(CONFIG.PLAYS_KEY, JSON.stringify(counts));
        } catch (e) {
            console.warn("Could not update plays:", e);
        }
    }

    // Returns the REAL average rating, or null when nobody rated yet.
    // The old code returned a fake 5.0 for every unrated game — removed.
    function getGameRating(id) {
        if (window.SFVX) return window.SFVX.getRating(id).avg;
        try {
            const ratings = JSON.parse(localStorage.getItem(CONFIG.RATINGS_KEY)) || {};
            const v = Number(ratings[id]);
            return v ? v : null;
        } catch (e) {
            return null;
        }
    }

    // One rating per visitor per game, changeable. Returns ids of achievements
    // unlocked by this rating (for the toast in handleStarClick).
    function rateGame(id, score) {
        let newly = [];
        if (window.SFVX) {
            newly = window.SFVX.rate(id, score) || [];
        } else {
            try {
                let ratings = JSON.parse(localStorage.getItem(CONFIG.RATINGS_KEY)) || {};
                ratings[id] = Number(score);
                localStorage.setItem(CONFIG.RATINGS_KEY, JSON.stringify(ratings));
            } catch (e) {
                console.warn("Could not save rating:", e);
            }
        }
        state._ratingOnlyRefresh = true;
        applyFilters(); // إعادة ترتيب الألعاب فوراً حسب التقييم الجديد
        return newly;
    }

/* ========================================================= 
    8. GAME CARD (Interactive & Clean Design) 
    ========================================================= */ 
    function renderGameCard(game, showFavorite = true) { 
        const id = game.id; 
        const title = game.title || "Untitled Game"; 
        const category = game.category || "Game"; 
        const thumbnail = game.thumb || game.thumbnail || game.image || ""; 

        // Real plays + real average rating for this game (no fakes).
        const currentPlays = getGamePlays(id);
        const ratingInfo = window.SFVX
            ? window.SFVX.getRating(id)
            : { avg: getGameRating(id), count: 0, my: null };
        const currentRating = ratingInfo.avg; // number, or null = nobody rated yet
        const ratingCount = ratingInfo.count || 0;
        const ratingLabel = currentRating === null
            ? (state.currentLanguage === "ar" ? "لا تقييم بعد — كن أول من يقيّم" : "No ratings yet — be the first to rate")
            : "(" + currentRating.toFixed(1) + " · " + ratingCount + ")";

        const tags = game.tags 
            ? String(game.tags).split(",").slice(0, 2).map(tag => tag.trim()).filter(Boolean).join(", ") 
            : ""; 

        const isFavorite = state.favorites.includes(String(id)) || state.favorites.includes(id); 

        const favoriteButton = showFavorite ? ` 
            <button 
                class="game-card-favorite ${isFavorite ? "active" : ""}" 
                data-id="${escapeHTML(id)}" 
                type="button" 
                aria-label="${isFavorite ? "Remove from favorites" : "Add to favorites"}" 
            > 
                ${isFavorite ? "★" : "☆"} 
            </button> 
        ` : ""; 

        const imageHTML = thumbnail ? ` 
            <img src="${escapeHTML(thumbnail)}" alt="${escapeHTML(title)}" loading="lazy" onerror="this.style.display='none'"> 
        ` : ` 
            <span class="game-placeholder-icon">🎮</span> 
        `; 

        return ` 
            <article class="game-card" data-id="${escapeHTML(id)}" data-category="${escapeHTML(category)}" tabindex="0" role="button" aria-label="${escapeHTML(title)}"> 
                ${favoriteButton} 
                <div class="game-card-image" style="background: radial-gradient(circle at center, rgba(124,60,255,.15), transparent 45%), var(--bg-elevated);"> 
                    ${imageHTML} 
                    <div class="game-image-overlay"></div> 
                    <span class="game-status">▶ PLAY</span> 
                </div> 

                <div class="game-card-content"> 
                    <div class="game-card-title">${escapeHTML(title)}</div> 
                    
                    <div class="game-card-meta"> 
                        <span class="game-card-category">${escapeHTML(category)}</span> 
                        <span>${escapeHTML(tags)}</span> 
                    </div> 

                    <!-- شريط المعلومات السفلي (زر اللعب + عدد الزيارات بتصميم شيك) -->
                    <div style="display: flex; align-items: center; justify-content: space-between; margin-top: 10px; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.08);">
                        <button class="game-card-play" data-id="${escapeHTML(id)}" type="button"> 
                            ${escapeHTML(translate("play"))} 
                        </button> 
                        <div style="display: flex; align-items: center; gap: 4px; font-size: 12px; color: var(--text-muted, #aaa);">
                            <span>🔥</span>
                            <span class="play-count-view-${escapeHTML(id)}">${currentPlays} لعب</span>
                        </div>
                    </div>

                    <!-- نظام النجوم التفاعلي الحقيقي (قابل للضغط لاختيار التقييم) -->
                    <div class="game-rating-stars-container" data-game-id="${escapeHTML(id)}" style="display: flex; align-items: center; justify-content: center; gap: 2px; margin-top: 10px; background: rgba(0,0,0,0.2); padding: 5px; border-radius: 8px;">
                        <div class="stars-list" style="display: flex; gap: 2px; cursor: pointer;">
                            ${[1, 2, 3, 4, 5].map(star => `
                                <span data-star="${star}" data-game-id="${escapeHTML(id)}" onclick="handleStarClick('${escapeHTML(id)}', ${star}, this)" style="font-size: 16px; color: ${star <= Math.round(currentRating || 0) ? '#a66bff' : '#555'}; transition: transform 0.1s;" onmouseover="this.style.transform='scale(1.2)'" onmouseout="this.style.transform='scale(1)'">★</span>
                            `).join('')}
                        </div>
                        <span class="rating-number-${escapeHTML(id)}" style="font-size: 11px; margin-right: 6px; color: #ffffff; font-weight: bold;">${escapeHTML(ratingLabel)}</span>
                    </div>
                </div> 
            </article> 
        `; 
    }
/* ========================================================= 
    9. RENDER GAMES 
    ========================================================= */ 
    function renderGames(grid, games, limit = null, showFavorite = true) { 
        if (!grid) return; 

        const list = limit ? games.slice(0, limit) : games; 

        if (!list.length) { 
            grid.innerHTML = ` 
                <div class="search-empty" style="grid-column:1/-1;"> 
                    <div class="empty-icon">🎮</div> 
                    <h2>${escapeHTML(translate("noGamesFound"))}</h2> 
                    <p>${escapeHTML(translate("tryDifferentGame"))}</p> 
                </div> 
            `; 
            return; 
        } 

        grid.innerHTML = list.map(game => renderGameCard(game, showFavorite)).join(""); 
        bindGameCardEvents(grid); 
    } 

    function bindGameCardNodes(root) {
        root.querySelectorAll(".game-card-play").forEach(button => {
            button.addEventListener("click", event => {
                event.stopPropagation();
                playGame(button.dataset.id);
            });
        });

        root.querySelectorAll(".game-card-favorite").forEach(button => {
            button.addEventListener("click", event => {
                event.stopPropagation();
                toggleFavorite(button.dataset.id);
            });
        });

        root.querySelectorAll(".game-card").forEach(card => {
            card.addEventListener("click", event => {
                // V2: star clicks must NOT bubble into playGame — without
                // this guard a star click rated the game AND navigated to
                // the player page (the overnight guard only excluded the
                // favorite/play buttons).
                if (event.target.closest(".game-card-favorite") || event.target.closest(".game-card-play") || event.target.closest(".game-rating-stars-container")) {
                    return;
                }
                playGame(card.dataset.id);
            });

            card.addEventListener("keydown", event => {
                if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    playGame(card.dataset.id);
                }
            });
        });
    }

    function bindGameCardEvents(grid) {
        if (grid) bindGameCardNodes(grid);
    }


/* ========================================================= 
    10. POPULAR / NEW 
    ========================================================= */ 
    function renderPopularGames() {
        renderGames(DOM.popularGrid, interleaveCategories(sortedPopularList()).slice(0, CONFIG.POPULAR_COUNT));
    }

    function renderNewGames() {
        renderGames(DOM.newGrid, sortedNewList().slice(0, 8));
    }

    /* ---------------------------------------------------------
       WORKSTREAM B v2 — RENDER MAIN + BATCHED (INFINITE-SCROLL) VIEW.
       Views (state.view): "default" (8+8 cards, unchanged),
       "all-popular" / "all-new" (View All: the whole sorted catalogue),
       "filtered" (search results / category / favorites / recent).
       The non-default views NEVER render the whole list at once:
       BATCH_SIZE (54) cards are appended per batch, then an
       IntersectionObserver sentinel (rootMargin 600px) loads the next
       batch as the visitor scrolls. Fallbacks, in order: a window scroll
       listener (when IntersectionObserver is missing, e.g. old browsers
       and jsdom) and a visible "Load more (N left)" button, which always
       works. Every view change tears the old batching down first
       (observer disconnected, sentinel + button removed).
       --------------------------------------------------------- */
    /* Batch 3 — ALL GAMES grid: the full catalog, category-interleaved,
   rendered in BATCH_SIZE (54) chunks on scroll. Separate observer from
   the search/view batching (state.batch) so the two never fight. */
const allGamesState = { list: [], rendered: 0, observer: null };

function renderAllGamesGrid() {
    const grid = document.getElementById("allGamesGrid");
    const section = document.getElementById("allGamesSection");
    if (!grid || !section) return;
    if (!allGamesState.list.length) {
        allGamesState.list = interleaveCategories([...state.allGames]);
        allGamesState.rendered = 0;
        grid.innerHTML = "";
    }
    appendAllGamesBatch();
}

function appendAllGamesBatch() {
    const grid = document.getElementById("allGamesGrid");
    if (!grid) return;
    const list = allGamesState.list;
    const start = allGamesState.rendered;
    if (start >= list.length) { updateAllGamesMore(); return; }
    const slice = list.slice(start, start + CONFIG.BATCH_SIZE);
    const temp = document.createElement("div");
    temp.innerHTML = slice.map(game => renderGameCard(game, true)).join("");
    bindGameCardNodes(temp);
    while (temp.firstChild) grid.appendChild(temp.firstChild);
    allGamesState.rendered += slice.length;
    updateAllGamesMore();
}

function updateAllGamesMore() {
    const box = document.getElementById("allGamesMore");
    if (!box) return;
    const left = allGamesState.list.length - allGamesState.rendered;
    if (left <= 0) { box.innerHTML = ""; return; }
    box.innerHTML = `<button type="button" class="sfvx-back-btn" id="allGamesLoadMore">`
        + escapeHTML(translate("loadMore"))
        + ` (${left})</button>`;
    document.getElementById("allGamesLoadMore")?.addEventListener("click", appendAllGamesBatch);
}

function setupAllGamesSentinel() {
    const sentinel = document.getElementById("allGamesSentinel");
    if (!sentinel || allGamesState.observer) return;
    if ("IntersectionObserver" in window && typeof window.IntersectionObserver === "function") {
        allGamesState.observer = new IntersectionObserver(entries => {
            entries.forEach(entry => { if (entry.isIntersecting) appendAllGamesBatch(); });
        }, { rootMargin: "600px" });
        allGamesState.observer.observe(sentinel);
    }
}

function currentBatchedList() {
        if (state.view === "all-popular") return sortedPopularList();
        if (state.view === "all-new") return sortedNewList();
        return state.filteredGames;
    }

    function teardownBatching() {
        if (state.batch.observer) {
            state.batch.observer.disconnect();
            state.batch.observer = null;
        }
        if (state.batch.scrollHandler) {
            window.removeEventListener("scroll", state.batch.scrollHandler);
            state.batch.scrollHandler = null;
        }
        document.getElementById("sfvxSentinel")?.remove();
        document.getElementById("sfvxLoadMoreWrap")?.remove();
        state.batch.rendered = 0;
        state.batch.list = [];
    }

    function ensureResultsBar() {
        let bar = document.getElementById("searchResultsBar");
        if (!bar) {
            const grid = DOM.popularGrid;
            if (!grid || !grid.parentNode) return null;
            bar = document.createElement("div");
            bar.id = "searchResultsBar";
            bar.className = "sfvx-results-bar";
            bar.innerHTML = '<button type="button" id="backToBrowseBtn" class="sfvx-back-btn"></button><span id="searchResultsText" role="status" aria-live="polite"></span>';
            grid.parentNode.insertBefore(bar, grid);
        }
        // Bind the Back button whether the bar came from games.html (the
        // patch) or was created here — but only once.
        const backBtn = bar.querySelector("#backToBrowseBtn");
        if (backBtn && !backBtn._sfvxBound) {
            backBtn._sfvxBound = true;
            backBtn.addEventListener("click", () => {
                resetView();
                scrollToTop();
            });
        }
        if (!document.getElementById("sfvxBatchStyles")) {
            const style = document.createElement("style");
            style.id = "sfvxBatchStyles";
            style.textContent = `.sfvx-results-bar{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:0 0 16px;padding:10px 14px;border:1px solid var(--border,rgba(255,255,255,.12));border-radius:12px;background:var(--bg-card,rgba(255,255,255,.04))}
.sfvx-back-btn{background:var(--bg-elevated,rgba(255,255,255,.08));color:inherit;border:1px solid var(--border,rgba(255,255,255,.2));border-radius:999px;padding:8px 14px;font-weight:700;cursor:pointer}
.sfvx-back-btn:hover{border-color:#7c3cff}
#searchResultsText{font-weight:700}
#sfvxLoadMoreWrap{text-align:center;margin:20px 0}
#sfvxLoadMoreBtn{min-width:220px}`;
            document.head.appendChild(style);
        }
        return bar;
    }

    function updateResultsBar(shown, total, hide) {
        const bar = ensureResultsBar();
        if (!bar) return;
        bar.style.display = hide ? "none" : "";
        if (hide) return;
        const label = state.view === "all-popular" ? translate("mostPopular")
            : state.view === "all-new" ? translate("newGamesTitle")
            : state.isSearching ? translate("searchResults")
            : translate("allGamesTitle");
        const text = bar.querySelector("#searchResultsText");
        if (text) {
            text.textContent = label + " — " + translate("showingCount")
                .replace("{shown}", String(shown)).replace("{total}", String(total));
        }
        const back = bar.querySelector("#backToBrowseBtn");
        if (back) back.textContent = translate("backToBrowse");
    }

    function updateLoadMoreButton() {
        const grid = DOM.popularGrid;
        if (!grid || !grid.parentNode) return;
        let wrap = document.getElementById("sfvxLoadMoreWrap");
        const remaining = state.batch.list.length - state.batch.rendered;
        if (state.view === "default" || remaining <= 0) {
            wrap?.remove();
            return;
        }
        if (!wrap) {
            wrap = document.createElement("div");
            wrap.id = "sfvxLoadMoreWrap";
            const btn = document.createElement("button");
            btn.type = "button";
            btn.id = "sfvxLoadMoreBtn";
            btn.className = "primary-button";
            btn.addEventListener("click", () => appendNextBatch());
            wrap.appendChild(btn);
            grid.parentNode.insertBefore(wrap, grid.nextSibling);
        }
        const btn = wrap.querySelector("#sfvxLoadMoreBtn");
        if (btn) {
            btn.textContent = translate("loadMoreRemaining").replace("{remaining}", String(remaining));
        }
    }

    function appendNextBatch() {
        const grid = DOM.popularGrid;
        if (!grid) return false;
        const list = state.batch.list;
        const start = state.batch.rendered;
        if (start >= list.length) {
            updateResultsBar(list.length, list.length, false);
            updateLoadMoreButton();
            return false;
        }
        const slice = list.slice(start, start + CONFIG.BATCH_SIZE);
        const temp = document.createElement("div");
        temp.innerHTML = slice.map(game => renderGameCard(game, true)).join("");
        bindGameCardNodes(temp);
        while (temp.firstChild) grid.appendChild(temp.firstChild);
        state.batch.rendered += slice.length;
        const sentinel = document.getElementById("sfvxSentinel");
        if (sentinel) grid.appendChild(sentinel);
        updateResultsBar(state.batch.rendered, list.length, false);
        updateLoadMoreButton();
        return true;
    }

    function setupSentinel() {
        const grid = DOM.popularGrid;
        if (!grid || !state.batch.list.length) return;
        let sentinel = document.getElementById("sfvxSentinel");
        if (!sentinel) {
            sentinel = document.createElement("div");
            sentinel.id = "sfvxSentinel";
            sentinel.setAttribute("aria-hidden", "true");
            sentinel.style.cssText = "height:1px;grid-column:1/-1;";
        }
        grid.appendChild(sentinel);
        if ("IntersectionObserver" in window && typeof window.IntersectionObserver === "function") {
            state.batch.observer = new IntersectionObserver(entries => {
                entries.forEach(entry => {
                    if (entry.isIntersecting) appendNextBatch();
                });
            }, { rootMargin: "600px" });
            state.batch.observer.observe(sentinel);
        } else {
            state.batch.scrollHandler = () => {
                const rect = sentinel.getBoundingClientRect();
                if (rect.top < window.innerHeight + 600) appendNextBatch();
            };
            window.addEventListener("scroll", state.batch.scrollHandler, { passive: true });
        }
    }

    function renderMain() {
        const grid = DOM.popularGrid;
        if (!grid) return;
        teardownBatching();
        const isDefault = state.view === "default";
        if (DOM.newGamesSection) {
    DOM.newGamesSection.style.display = isDefault ? "" : "none";
  }
  const allSection = document.getElementById("allGamesSection");
  if (allSection) allSection.style.display = isDefault ? "" : "none";
        if (DOM.searchEmpty) {
            DOM.searchEmpty.hidden = !(state.isSearching && state.view === "filtered" && state.filteredGames.length === 0);
        }
        // جديد (Batch 3): default view also shows the full catalog grid.
  if (isDefault) {
    updateResultsBar(0, 0, true);
    renderPopularGames();
    renderNewGames();
    const allSection = document.getElementById("allGamesSection");
    if (allSection) allSection.style.display = "";
    renderAllGamesGrid();
    setupAllGamesSentinel();
    return;
  }
        const list = currentBatchedList();
        state.batch.list = list;
        state.batch.rendered = 0;
        grid.innerHTML = "";
        updateResultsBar(0, list.length, false);
        appendNextBatch();
        setupSentinel();
        updateLoadMoreButton();
    }

    function renderFilteredGames() {
        renderMain();
    }


/* ========================================================= 
    11. CATEGORIES 
    ========================================================= */ 
    /* ---------------------------------------------------------
       WORKSTREAM B v2 — STRETCH: categories built from the data.
       The old list hardcoded 7 categories: Puzzle (740 games!) was
       missing and "strategy" matched 0 games. Now the bar lists every
       real category, biggest first, so all 19 values in games.json are
       reachable (except the 2 games whose category is an empty string —
       a data defect, not a UI one). Before games.json loads, the old
       hardcoded list is used so the bar is never empty.
       --------------------------------------------------------- */
    function getCategories() {
        if (!state.allGames.length) {
            return ["all", "action", "adventure", "racing", "sports", "strategy", "arcade"];
        }
        const counts = {};
        state.allGames.forEach(game => {
            const category = String(game.category || "").trim();
            if (category) counts[category] = (counts[category] || 0) + 1;
        });
        return ["all"].concat(Object.keys(counts).sort((a, b) =>
            (counts[b] - counts[a]) || a.localeCompare(b)));
    }

    const CATEGORY_LABEL_KEYS = {
        "puzzle": "puzzle", "hypercasual": "hypercasual", "shooting": "shooting",
        "clicker": "clicker", "girls": "girls", "stickman": "stickman",
        "boys": "boys", "multiplayer": "multiplayer", "cooking": "cooking",
        "soccer": "soccer", ".io": "io", "2 player": "twoPlayer", "3d": "threeD"
    };

    function categoryLabel(category) {
        if (category === "all") return translate("all");
        const lower = String(category || "").toLowerCase();
        const key = CATEGORY_LABEL_KEYS[lower] || lower;
        const label = translate(key);
        return label === key ? category : label;
    }

    function renderCategories() { 
        if (!DOM.categoriesList) return; 

        const categories = getCategories(); 

        DOM.categoriesList.innerHTML = categories.map(category => { 
            return ` 
                <button class="category-button ${category === state.currentCategory ? "active" : ""}" data-category="${category}" type="button"> 
                    ${escapeHTML(categoryLabel(category))} 
                </button> 
            `; 
        }).join(""); 

        DOM.categoriesList.querySelectorAll(".category-button").forEach(button => { 
            button.addEventListener("click", () => { 
                filterByCategory(button.dataset.category); 
            }); 
        }); 
    }


/* ========================================================= 
    12. FILTERING 
    ========================================================= */ 
    function filterByCategory(category) { 
        state.currentCategory = category || "all"; 
        renderCategories(); 
        applyFilters(); 
    } 

    function applyFilters() {
        // Rating-only refresh (from a star click): update the numbers in
        // place instead of re-rendering the whole grid, so the visitor
        // does not lose their scroll position mid-list. The sort order
        // refreshes on the next filter/navigation change.
        if (state._ratingOnlyRefresh) {
            state._ratingOnlyRefresh = false;
            updateVisibleRatings();
            return;
        }

        let games = [...state.allGames];

        if (state.currentCategory !== "all") {
            games = games.filter(game =>
                String(game.category || "").toLowerCase() === state.currentCategory.toLowerCase()
            );
        }

        if (state.searchQuery && state.searchQuery.trim()) {
            games = fuzzySearch(state.searchQuery, games);
            state.isSearching = true;
        } else {
            state.isSearching = false;
        }

        state.filteredGames = games;
        if (state.isSearching || state.currentCategory !== "all") {
            state.view = "filtered";
        } else if (state.view !== "all-popular" && state.view !== "all-new") {
            state.view = "default";
        }
        renderMain();
    }

    /* Re-paints star colours + rating labels on the cards that are
       currently on screen, without touching order or scroll. */
    function updateVisibleRatings() {
        document.querySelectorAll(".game-rating-stars-container").forEach(container => {
            const id = container.getAttribute("data-game-id");
            if (!id) return;
            const info = window.SFVX
                ? window.SFVX.getRating(id)
                : { avg: getGameRating(id), count: 0 };
            container.querySelectorAll(".stars-list span").forEach((star, index) => {
                star.style.color = (index + 1) <= Math.round(info.avg || 0) ? "#a66bff" : "#555";
            });
            const label = container.querySelector('[class^="rating-number-"]');
            if (label) {
                label.textContent = info.avg === null
                    ? (state.currentLanguage === "ar" ? "لا تقييم بعد — كن أول من يقيّم" : "No ratings yet — be the first to rate")
                    : "(" + info.avg.toFixed(1) + " · " + (info.count || 0) + ")";
            }
        });
    }


/* ========================================================= 
    13. SEARCH 
    ========================================================= */ 
    function handleSearch(query) { 
        state.searchQuery = String(query || ""); 

        if (DOM.clearSearch) { 
            DOM.clearSearch.classList.toggle("visible", state.searchQuery.length > 0); 
        } 

        applyFilters(); 
    } 

    function clearSearch() { 
        if (DOM.searchInput) { 
            DOM.searchInput.value = ""; 
        } 

        state.searchQuery = ""; 

        if (DOM.clearSearch) { 
            DOM.clearSearch.classList.remove("visible"); 
        } 

        resetView(false); 

        if (DOM.searchInput) { 
            DOM.searchInput.focus(); 
        } 
    }


/* =========================================================
    14. GAME PLAY
    ========================================================= */
function playGame(id) { 
        if (id === undefined || id === null || id === "") return; 

        // زيادة عداد الزيارات فوراً عند الضغط على اللعبة
        incrementGamePlays(id);

        const url = `${CONFIG.GAME_PLAYER_URL}?id=${encodeURIComponent(id)}`; 
        window.location.href = url; 
    }

    function playRandomGame() { 
        if (!state.allGames.length) return; 

        const index = Math.floor(Math.random() * state.allGames.length); 
        const game = state.allGames[index]; 

        if (game) { 
            playGame(game.id); 
        } 
    }


/* ========================================================= 
    15. FAVORITES 
    ========================================================= */ 
    function normalizeFavoriteId(id) { 
        return String(id); 
    } 

    function toggleFavorite(id) { 
        const favoriteId = normalizeFavoriteId(id); 
        const index = state.favorites.findIndex(item => normalizeFavoriteId(item) === favoriteId); 

        if (index !== -1) { 
            state.favorites.splice(index, 1); 
        } else { 
            state.favorites.push(favoriteId); 
        } 

        saveFavorites(); 
        renderFavoritesBadge(); 
        applyFilters(); 
        const isFavorite = state.favorites.some(item => normalizeFavoriteId(item) === favoriteId);
        document.querySelectorAll(".game-card-favorite").forEach(button => {
            if (normalizeFavoriteId(button.dataset.id) !== favoriteId) return;
            button.classList.toggle("active", isFavorite);
            button.textContent = isFavorite ? "★" : "☆";
            button.setAttribute("aria-label", isFavorite ? "Remove from favorites" : "Add to favorites");
        });
    } 

    function loadFavorites() { 
        try { 
            const saved = localStorage.getItem(CONFIG.FAVORITES_KEY); 
            if (!saved) { 
                state.favorites = []; 
                return; 
            } 

            const parsed = JSON.parse(saved); 
            state.favorites = Array.isArray(parsed) ? parsed.map(item => String(item)) : []; 
        } catch (error) { 
            console.warn("Favorites storage error:", error); 
            state.favorites = []; 
        } 

        renderFavoritesBadge(); 
    } 

    function saveFavorites() { 
        try { 
            localStorage.setItem(CONFIG.FAVORITES_KEY, JSON.stringify(state.favorites)); 
        } catch (error) { 
            console.warn("Could not save favorites:", error); 
        } 
    } 

    function renderFavoritesBadge() { 
        if (!DOM.favoritesBadge) return; 

        const count = state.favorites.length; 
        DOM.favoritesBadge.textContent = count; 
        DOM.favoritesBadge.style.display = count > 0 ? "inline-flex" : "none"; 
    } 

    function showFavorites() {
        const favorites = state.allGames.filter(game =>
            state.favorites.includes(String(game.id))
        );

        state.filteredGames = favorites;
        state.isSearching = true;
        state.view = "filtered";
        state.searchQuery = "";
        state.currentCategory = "all";

        if (DOM.searchInput) {
            DOM.searchInput.value = "";
        }

        if (DOM.clearSearch) {
            DOM.clearSearch.classList.remove("visible");
        }

        renderCategories();
        renderMain();
     const section = document.getElementById("popularSection");
    if (section && typeof section.scrollIntoView === "function") {
        section.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    }
 
/* ========================================================= 
   16. STATS & LANGUAGE & THEME & UI ENGINE
   ========================================================= */ 

function updateStats() {
    if (DOM.totalGamesCount) {
        DOM.totalGamesCount.textContent = state.allGames.length;
    }

    if (DOM.categoriesCount) {
        const categories = new Set(state.allGames.map(game => game.category).filter(Boolean));
        DOM.categoriesCount.textContent = categories.size;
    }
}


/* --------------------------------------------------------- 
   17. LANGUAGE STATE 
   --------------------------------------------------------- */ 

function loadLanguage() {
    try {
        const saved = localStorage.getItem(CONFIG.LANGUAGE_KEY);
        if (saved && TRANSLATIONS[saved]) {
            state.currentLanguage = saved;
            return;
        }
    } catch (e) {}

    // IP geolocation (cached result only — synchronous, no network wait).
    // SFVXGeo.getCachedLanguage() returns null when the user has an
    // explicit choice, when there is no cache, or when it expired.
    if (window.SFVXGeo) {
        const geoLang = window.SFVXGeo.getCachedLanguage();
        if (geoLang && TRANSLATIONS[geoLang]) {
            state.currentLanguage = geoLang;
            return;
        }
    }

    const browserLang = navigator.language || navigator.userLanguage;
    const langCode = browserLang ? browserLang.split('-')[0] : "ar";

    if (TRANSLATIONS[langCode]) {
        state.currentLanguage = langCode;
        return;
    }

    state.currentLanguage = "ar";
}

function setLanguage(language, explicit = true) {
    if (!TRANSLATIONS[language]) return;

    state.currentLanguage = language;
    if (explicit) {
        try {
            localStorage.setItem(CONFIG.LANGUAGE_KEY, language);
        } catch (error) {}
    }

    applyTranslations();
    closeLanguageDropdown();
}

function applyTranslations() {
    const language = TRANSLATIONS[state.currentLanguage] || TRANSLATIONS.en;

    document.querySelectorAll("[data-i18n]").forEach(element => {
        const key = element.dataset.i18n;
        if (language[key] !== undefined) {
            element.textContent = language[key];
        }
    });

    document.querySelectorAll("[data-i18n-placeholder]").forEach(element => {
        const key = element.dataset.i18nPlaceholder;
        if (language[key] !== undefined) {
            element.placeholder = language[key];
        }
    });

    document.querySelectorAll("[data-i18n-aria]").forEach(element => {
        const key = element.dataset.i18nAria;
        if (language[key] !== undefined) {
            element.setAttribute("aria-label", language[key]);
        }
    });

    if (DOM.languageCurrent) {
        const names = { en: "EN", ar: "AR", es: "ES", fr: "FR", de: "DE", pt: "PT", ru: "RU", tr: "TR", zh: "中文" };
        DOM.languageCurrent.textContent = names[state.currentLanguage] || state.currentLanguage.toUpperCase();
    }

    const isRTL = state.currentLanguage === "ar";
    document.documentElement.dir = isRTL ? "rtl" : "ltr";
    document.documentElement.lang = state.currentLanguage;

    if (DOM.languageOptions) {
        DOM.languageOptions.forEach(option => {
            option.classList.toggle("active", option.dataset.language === state.currentLanguage);
        });
    }

    renderCategories();
    if (state.allGames.length) {
        applyFilters();
    }
}

/* --------------------------------------------------------- 
   18. THEME 
   --------------------------------------------------------- */ 

function setTheme(theme) {
    state.theme = (theme === "dark" || theme === "light") ? theme : "dark";
    document.documentElement.setAttribute("data-theme", state.theme);

    if (DOM.themeIcon) {
        DOM.themeIcon.textContent = state.theme === "dark" ? "🌙" : "☀️";
    }

    if (DOM.themeToggle) {
        DOM.themeToggle.setAttribute(
            "aria-label",
            state.theme === "dark" ? "Switch to light theme" : "Switch to dark theme"
        );
    }

    try {
        localStorage.setItem(CONFIG.THEME_KEY, state.theme);
    } catch (error) {}
}

function loadTheme() {
    try {
        const saved = localStorage.getItem(CONFIG.THEME_KEY);
        if (saved === "dark" || saved === "light") {
            setTheme(saved);
            return;
        }
    } catch (error) {}

    const prefersLight = window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches;
    setTheme(prefersLight ? "light" : "dark");
}

function toggleTheme() {
    setTheme(state.theme === "dark" ? "light" : "dark");
}

/* --------------------------------------------------------- 
   19. LANGUAGE DROPDOWN 
   --------------------------------------------------------- */ 

function toggleDropdownState(isOpen) {
    if (!DOM.languageDropdown) return;
    DOM.languageDropdown.hidden = !isOpen;
    DOM.languageButton?.setAttribute("aria-expanded", String(isOpen));
    document.getElementById("languageSelector")?.classList.toggle("open", isOpen);
}

const openLanguageDropdown = () => toggleDropdownState(true);
const closeLanguageDropdown = () => toggleDropdownState(false);

function toggleLanguageDropdown() {
    if (!DOM.languageDropdown) return;
    toggleDropdownState(DOM.languageDropdown.hidden);
}

/* --------------------------------------------------------- 
   20. SIDEBAR 
   --------------------------------------------------------- */ 

function updateSidebar() {
    DOM.sidebar?.classList.toggle("open", state.isSidebarOpen);
    DOM.sidebarOverlay?.classList.toggle("active", state.isSidebarOpen);
    DOM.menuButton?.setAttribute("aria-expanded", String(state.isSidebarOpen));
    document.body.style.overflow = state.isSidebarOpen ? "hidden" : "";
}

const openSidebar = () => { state.isSidebarOpen = true; updateSidebar(); };
const closeSidebar = () => { state.isSidebarOpen = false; updateSidebar(); };
const toggleSidebar = () => { state.isSidebarOpen = !state.isSidebarOpen; updateSidebar(); };

/* --------------------------------------------------------- 
   21. NAVIGATION 
   --------------------------------------------------------- */ 

function setupNavigation() {
    document.querySelectorAll(".sidebar-link").forEach(link => {
        link.addEventListener("click", event => {
            event.preventDefault();
            const section = link.dataset.section;
            setActiveNavigation(link);

            const actions = {
                home: () => { resetView(); scrollToTop(); },
                games: () => { resetView(); scrollToTop(); },
                popular: showPopularSection,
                new: showNewSection,
                recent: showRecentGames,
                favorites: showFavorites,
                random: playRandomGame,
                leaderboard: showLeaderboard,
                achievements: showAchievements
            };

            if (window.innerWidth <= 850) {
                closeSidebar();
            }

         actions[section]?.();
        });
    });
}

function setActiveNavigation(link) {
    document.querySelectorAll(".sidebar-link").forEach(item => item.classList.remove("active"));
    link?.classList.add("active");
}

const scrollToTop = () => window.scrollTo({ top: 0, behavior: "smooth" });

function resetSectionState() {
    state.currentCategory = "all";
    state.searchQuery = "";
    if (DOM.searchInput) DOM.searchInput.value = "";
    renderCategories();
}

    /* WORKSTREAM B v2 — View All now opens the paginated full list
       (54 cards per batch, infinite scroll), instead of re-rendering the
       same 8 cards. Sidebar Popular / New use the same view. */
    function openAllView(mode) {
        resetSectionState();
        state.isSearching = false;
        state.view = mode === "new" ? "all-new" : "all-popular";
        renderMain();
        const section = document.getElementById("popularSection");
        if (section && typeof section.scrollIntoView === "function") {
            section.scrollIntoView({ behavior: "smooth", block: "start" });
        }
    }

    function showPopularSection() {
        openAllView("popular");
    }

    function showNewSection() {
        openAllView("new");
    }

    function showRecentGames() {
        resetSectionState();
        state.isSearching = true;
        state.view = "filtered";
        const recent = [...state.allGames].reverse().slice(0, CONFIG.GAMES_PER_PAGE);
        state.filteredGames = recent;
        renderMain();
        const section = document.getElementById("popularSection");
    if (section && typeof section.scrollIntoView === "function") {
        section.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    }

/* =========================================================
   REAL LEADERBOARD + ACHIEVEMENTS (replaces the old "coming soon").
   Leaderboard of games = ranked by real play counts (backend total when
   configured, this device's counts otherwise). Players board needs the
   free backend (see backend/supabase-setup.md); without it the page says
   so honestly instead of showing fake names.
   ========================================================= */
function leaderboardRowHTML(rank, game) {
    const plays = getGamePlays(game.id);
    const info = window.SFVX ? window.SFVX.getRating(game.id) : { avg: getGameRating(game.id), count: 0 };
    const thumb = game.thumb || game.thumbnail || game.image || "";
    const medal = rank === 1 ? "🥇" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : ("#" + rank);
    return `
        <div class="sfvx-lb-row" onclick="window.location.href='${CONFIG.GAME_PLAYER_URL}?id=${encodeURIComponent(game.id)}'">
            <span class="sfvx-lb-rank">${medal}</span>
            ${thumb ? `<img class="sfvx-lb-thumb" src="${escapeHTML(thumb)}" alt="" loading="lazy">` : `<span class="sfvx-lb-thumb">🎮</span>`}
            <span class="sfvx-lb-title">${escapeHTML(game.title || "Untitled Game")}</span>
            <span class="sfvx-lb-num">🔥 ${plays} ${state.currentLanguage === "ar" ? "لعب" : "plays"}</span>
            <span class="sfvx-lb-num">${info.avg === null ? "—" : "★ " + info.avg.toFixed(1) + " (" + (info.count || 0) + ")"}</span>
        </div>`;
}

function showLeaderboard() {
    if (!DOM.popularGrid) return;
    state.isSearching = true;
    if (DOM.newGamesSection) DOM.newGamesSection.style.display = "none";
    const ranked = [...state.allGames]
        .sort((a, b) => getGamePlays(b.id) - getGamePlays(a.id))
        .slice(0, 10);
    const hasAnyPlay = ranked.some(g => getGamePlays(g.id) > 0);
    const ar = state.currentLanguage === "ar";
    let html = `<div style="grid-column:1/-1;">
        <h2 style="margin:0 0 4px;">🏆 ${escapeHTML(translate("leaderboard"))}</h2>
        <p style="color:var(--text-muted,#aaa);margin:0 0 16px;">${ar ? "ترتيب حقيقي حسب عدد مرات اللعب الفعلية." : "Ranked by real play counts."}</p>`;
    if (!hasAnyPlay) {
        html += `<div class="search-empty"><div class="empty-icon">🏆</div>
            <h2>${ar ? "لا توجد بيانات بعد" : "No plays yet"}</h2>
            <p>${ar ? "كن أول من يلعب — العداد يبدأ من أول لعبة تفتحها." : "Be the first to play — the count starts with the first game you open."}</p></div>`;
    } else {
        html += `<div class="sfvx-lb-list">` + ranked.filter(g => getGamePlays(g.id) > 0).map((g, i) => leaderboardRowHTML(i + 1, g)).join("") + `</div>`;
    }
    html += `<div id="sfvxPlayersBoard" style="margin-top:24px;"><h3 style="margin:0 0 8px;">👥 ${ar ? "أفضل اللاعبين" : "Top players"}</h3>
        <p style="color:var(--text-muted,#aaa);margin:0;">${ar ? "جارٍ التحميل…" : "Loading…"}</p></div></div>`;
    DOM.popularGrid.innerHTML = html;
    const section = document.getElementById("popularSection");
    if (section && typeof section.scrollIntoView === "function") {
        section.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    if (window.SFVX) {
        window.SFVX.getTopPlayers(10).then(rows => {
            const box = document.getElementById("sfvxPlayersBoard");
            if (!box) return;
            if (rows === null) {
                box.innerHTML = `<h3 style="margin:0 0 8px;">👥 ${ar ? "أفضل اللاعبين" : "Top players"}</h3>
                    <p style="color:var(--text-muted,#aaa);margin:0;">${ar ? "تظهر قائمة اللاعبين بعد تفعيل الباكند المجاني (Supabase) — انظر backend/supabase-setup.md." : "The players board appears once the free backend (Supabase) is switched on — see backend/supabase-setup.md."}</p>`;
                return;
            }
            if (!rows.length) {
                box.innerHTML = `<h3 style="margin:0 0 8px;">👥 ${ar ? "أفضل اللاعبين" : "Top players"}</h3>
                    <p style="color:var(--text-muted,#aaa);margin:0;">${ar ? "لا يوجد لاعبون مسجلون بعد — العب وقيّم لتتصدر القائمة." : "No players yet — play and rate to top the board."}</p>`;
                return;
            }
            box.innerHTML = `<h3 style="margin:0 0 8px;">👥 ${ar ? "أفضل اللاعبين" : "Top players"}</h3><div class="sfvx-lb-list">` +
                rows.map((r, i) => `<div class="sfvx-lb-row"><span class="sfvx-lb-rank">${i + 1}</span>
                    <span class="sfvx-lb-title">${escapeHTML(r.display_name || (ar ? "زائر" : "Visitor"))}</span>
                    <span class="sfvx-lb-num">🎮 ${Number(r.games_played) || 0} ${ar ? "لعبة" : "games"}</span>
                    <span class="sfvx-lb-num">🔥 ${Number(r.total_plays) || 0} ${ar ? "لعب" : "plays"}</span>
                    <span class="sfvx-lb-num">⭐ ${Number(r.ratings_given) || 0}</span></div>`).join("") + `</div>`;
        });
    }
}

function showAchievements() {
    if (!DOM.popularGrid) return;
    state.isSearching = true;
    if (DOM.newGamesSection) DOM.newGamesSection.style.display = "none";
    const ar = state.currentLanguage === "ar";
    const list = window.SFVX ? window.SFVX.listAchievements() : [];
    const unlocked = list.filter(a => a.unlocked).length;
    DOM.popularGrid.innerHTML = `<div style="grid-column:1/-1;">
        <h2 style="margin:0 0 4px;">🏅 ${escapeHTML(translate("achievements"))}</h2>
        <p style="color:var(--text-muted,#aaa);margin:0 0 16px;">${ar ? "إنجازات حقيقية تُفتح من لعبك وتقييمك — " + unlocked + " من " + list.length : "Real achievements unlocked by playing and rating — " + unlocked + " of " + list.length}</p>
        <div class="sfvx-ach-grid">` + list.map(a => `
            <div class="sfvx-ach-card ${a.unlocked ? "unlocked" : "locked"}">
                <div class="sfvx-ach-icon">${a.unlocked ? a.icon : "🔒"}</div>
                <div class="sfvx-ach-name">${escapeHTML(ar ? a.ar : a.en)}</div>
                <div class="sfvx-ach-desc">${escapeHTML(ar ? a.desc_ar : a.desc_en)}</div>
                <div class="sfvx-ach-state">${a.unlocked ? (ar ? "✅ مفتوح" : "✅ Unlocked") : (ar ? "مقفل" : "Locked")}</div>
            </div>`).join("") + `</div></div>`;
    const section = document.getElementById("popularSection");
    if (section && typeof section.scrollIntoView === "function") {
        section.scrollIntoView({ behavior: "smooth", block: "start" });
    }
}

/* --------------------------------------------------------- 
   22. RESET VIEW 
   --------------------------------------------------------- */ 

    function resetView(focusSearch = false) {
        state.filteredGames = [...state.allGames];
        state.currentCategory = "all";
        state.searchQuery = "";
        state.isSearching = false;
        state.view = "default";

        if (searchDebounceTimer) {
            clearTimeout(searchDebounceTimer);
            searchDebounceTimer = null;
        }

        if (DOM.searchInput) DOM.searchInput.value = "";
        DOM.clearSearch?.classList.remove("visible");
        if (DOM.searchEmpty) DOM.searchEmpty.hidden = true;
        if (DOM.newGamesSection) DOM.newGamesSection.style.display = "";

        renderCategories();
        renderMain();

        if (focusSearch && DOM.searchInput) {
            DOM.searchInput.focus();
        }
    }

/* --------------------------------------------------------- 
   23. HERO 
   --------------------------------------------------------- */ 

function updateHero() {
    const section = DOM.featuredGame;
    if (!section || !state.allGames.length) return;
    const pinned = CONFIG.FEATURED_GAME_ID
        ? state.allGames.find(g => String(g.id) === String(CONFIG.FEATURED_GAME_ID))
        : null;
    const game = pinned || getFeaturedGame();
    if (!game) return;
    section.dataset.gameId = game.id;
    const titleEl = document.getElementById("heroGameTitle");
    if (titleEl) titleEl.textContent = game.title || "";
    const thumbEl = document.getElementById("heroGameThumb");
    const thumb = game.thumb || game.thumbnail || game.image || "";
    if (thumbEl && thumb) {
        thumbEl.src = thumb;
        thumbEl.alt = game.title || "";
        thumbEl.style.display = "";
    }
}

/* --------------------------------------------------------- 
   24. EVENT LISTENERS 
   --------------------------------------------------------- */ 

function setupEventListeners() {
    if (DOM.searchForm) {
        DOM.searchForm.addEventListener("submit", event => {
            event.preventDefault();
            if (searchDebounceTimer) { clearTimeout(searchDebounceTimer); searchDebounceTimer = null; }
            handleSearch(DOM.searchInput ? DOM.searchInput.value : "");
        });
    }

    if (DOM.searchInput) {
        DOM.searchInput.addEventListener("input", event => debouncedHandleSearch(event.target.value));
        DOM.searchInput.addEventListener("keydown", event => {
            if (event.key === "Escape") clearSearch();
        });
    }

    DOM.clearSearch?.addEventListener("click", clearSearch);

    document.addEventListener("keydown", event => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
            event.preventDefault();
            DOM.searchInput?.focus();
            DOM.searchInput?.select();
        }
        if (event.key === "Escape") {
            closeLanguageDropdown();
            if (state.isSidebarOpen) closeSidebar();
        }
    });

    DOM.resetSearchBtn?.addEventListener("click", () => { resetView(); scrollToTop(); });
    DOM.languageButton?.addEventListener("click", event => { event.stopPropagation(); toggleLanguageDropdown(); });

    DOM.languageOptions.forEach(option => {
        option.addEventListener("click", () => setLanguage(option.dataset.language));
    });

    document.addEventListener("click", event => {
        const selector = document.getElementById("languageSelector");
        if (selector && !selector.contains(event.target)) {
            closeLanguageDropdown();
        }
    });

    DOM.themeToggle?.addEventListener("click", toggleTheme);
    DOM.menuButton?.addEventListener("click", toggleSidebar);
    DOM.sidebarClose?.addEventListener("click", closeSidebar);
    DOM.sidebarOverlay?.addEventListener("click", closeSidebar);

    // Batch 3: play the pinned hero game, not the auto one.
  DOM.heroPlayButton?.addEventListener("click", () => {
    const id = DOM.featuredGame?.dataset.gameId;
    if (id) playGame(id);
  });

    DOM.heroInfoButton?.addEventListener("click", () => {
        if (!getFeaturedGame()) return;
        document.getElementById("popularSection")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    DOM.heroRandomButton?.addEventListener("click", playRandomGame);
    DOM.randomGameLink?.addEventListener("click", event => { event.preventDefault(); playRandomGame(); });
    DOM.profileButton?.addEventListener("click", openProfilePanel);

    document.querySelectorAll(".view-all-button").forEach(button => {
        button.addEventListener("click", () => {
            const view = button.dataset.view;
            if (view === "popular") showPopularSection();
            else if (view === "new") showNewSection();
        });
    });

    window.addEventListener("resize", () => {
        if (window.innerWidth > 850 && state.isSidebarOpen) {
            closeSidebar();
        }
    });
}

/* --------------------------------------------------------- 
   25. INIT & START
   --------------------------------------------------------- */ 

// دالة تفاعل النجوم الحقيقية بالضغط
// NOTE: the live site never exposed this to window, so the inline
// onclick="handleStarClick(...)" on every star threw ReferenceError and
// rating did nothing. Exposed below (window.handleStarClick = ...).
function handleStarClick(gameId, score, element) {
    // حفظ التقييم الحقيقي (محلياً + Supabase عند تفعيله)
    const newly = rateGame(gameId, score) || [];
    newly.forEach(id => {
        const a = window.SFVX ? window.SFVX.achievementById(id) : null;
        if (a) showToast("🏅 " + (state.currentLanguage === "ar" ? "إنجاز جديد: " + a.ar : "New achievement: " + a.en));
    });
    
    // تحديث شكل النجوم بصرياً في نفس البطاقة فوراً وبشكل جذاب
    const starsList = element.parentElement;
    const stars = starsList.querySelectorAll('span');
    
    stars.forEach((s, index) => {
        const starValue = index + 1;
        if (starValue <= score) {
            s.style.color = '#a66bff'; // بنفسجي للنقاط المختارة
        } else {
            s.style.color = '#555';   // رمادي للنقاط غير المختارة
        }
    });

    // تحديث رقم التقييم المجاور مباشرة (المتوسط الحقيقي + عدد المقيّمين)
    const container = starsList.closest('.game-rating-stars-container');
    const ratingNum = container.querySelector(`[class^="rating-number-"]`);
    if (ratingNum) {
        const info = window.SFVX ? window.SFVX.getRating(gameId) : { avg: score, count: 1 };
        ratingNum.textContent = info.avg === null ? "(—)" : `(${info.avg.toFixed(1)} · ${info.count})`;
    }
}
// Expose to window: the card HTML calls handleStarClick() from an inline
// onclick attribute, which can only see globals.
window.handleStarClick = handleStarClick;

// Test hook (no UI effect): lets the jsdom harness call the search,
// batching and ranking helpers directly. Harmless in production.
window.__SFVX_TEST__ = {
    fuzzySearch, levenshteinDistance, getCategories, categoryLabel,
    getRankingScore, getAddedDateForGame, sortedPopularList, sortedNewList,
    openAllView, appendNextBatch, renderMain, handleSearch, applyFilters,
    resetView, state, CONFIG
};
window.SFVXPlayGame = playGame;
async function init() {
    loadTheme();
    loadLanguage();
    loadFavorites();
    applyTranslations();

    // IP-based language detection (async, ~3 s timeout, silent fail).
    // Applies only when there is no explicit user choice; the result
    // is cached 7 days by sfvx-geo.js and is NOT saved as a user pick.
    if (window.SFVXGeo) {
        try {
            window.SFVXGeo.detectAsync((geoLang) => {
                if (geoLang && geoLang !== state.currentLanguage) {
                    setLanguage(geoLang, false);
                }
            });
        } catch (e) { /* geo is best-effort only — never break init() */ }
    }
    setupNavigation();
    setupEventListeners();
    if (window.SFVX) {
        try { await window.SFVX.init(); } catch (e) {}
        updateProfileButton();
    }
    injectSFVXStyles();
    const rankingPromise = loadPopularityRanking();
  await loadPicks();
    await loadGames();
  renderPicks();
    // Ranking file is optional: if it arrived, re-render so Most Popular /
    // New Games use it; if it 404'd, the lists above already used the
    // overnight fallback order and nothing changes.
    if (await rankingPromise) {
        renderCategories();
        if (state.gamesLoaded) renderMain();
    }
    applyTranslations();
    // Pull shared backend totals (if Supabase is configured) and re-render
    // the visible cards so the numbers are the real site-wide ones.
    if (window.SFVX) {
        try {
            const ok = await refreshVisibleStats();
            if (ok) { renderPopularGames(); renderNewGames(); renderPicks(); }
        } catch (e) {}
    }
    renderHouseAd();

    console.log("======================================");
    console.log("SFV-X GAMES ENGINE v2.0.1");
    console.log(`Games: ${state.allGames.length}`);
    console.log(`Language: ${state.currentLanguage}`);
    console.log(`Theme: ${state.theme}`);
    console.log("Engine initialized successfully.");
    console.log("======================================");
}

/* =========================================================
   SFVX — NEW HELPERS (profile panel, toast, house ads, backend refresh)
   ========================================================= */

function refreshVisibleStats() {
    if (!window.SFVX) return Promise.resolve(false);
    const ids = [];
    document.querySelectorAll(".game-card[data-id]").forEach(card => {
        if (ids.indexOf(card.dataset.id) === -1) ids.push(card.dataset.id);
    });
    return window.SFVX.refreshStats(ids);
}

/* Injected styles for the new SFVX blocks (leaderboard, achievements,
   profile modal, toast, house ad). Uses the site's own CSS variables with
   dark fallbacks, so no games.css edit is needed. */
function injectSFVXStyles() {
    if (document.getElementById("sfvxStyles")) return;
    const style = document.createElement("style");
    style.id = "sfvxStyles";
    style.textContent = `
.sfvx-lb-list{display:flex;flex-direction:column;gap:8px}
.sfvx-lb-row{display:flex;align-items:center;gap:12px;padding:10px 12px;border:1px solid var(--border,rgba(255,255,255,.12));border-radius:12px;background:var(--bg-card,rgba(255,255,255,.04));cursor:pointer}
.sfvx-lb-row:hover{border-color:#7c3cff}
.sfvx-lb-rank{font-size:20px;min-width:34px;text-align:center}
.sfvx-lb-thumb{width:56px;height:42px;object-fit:cover;border-radius:8px;background:#222}
.sfvx-lb-title{flex:1;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sfvx-lb-num{font-size:13px;color:var(--text-muted,#aaa);white-space:nowrap}
.sfvx-ach-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.sfvx-ach-card{padding:14px;border:1px solid var(--border,rgba(255,255,255,.12));border-radius:12px;background:var(--bg-card,rgba(255,255,255,.04));text-align:center}
.sfvx-ach-card.locked{opacity:.55}
.sfvx-ach-card.unlocked{border-color:#7c3cff}
.sfvx-ach-icon{font-size:28px}
.sfvx-ach-name{font-weight:700;margin-top:6px}
.sfvx-ach-desc{font-size:12px;color:var(--text-muted,#aaa);margin-top:4px}
.sfvx-ach-state{font-size:12px;margin-top:8px}
.sfvx-overlay{position:fixed;inset:0;background:rgba(0,0,0,.7);z-index:9999;display:flex;align-items:flex-start;justify-content:center;padding:20px;overflow:auto}
.sfvx-modal{position:relative;width:100%;max-width:520px;background:var(--bg-card,#1a1a22);color:var(--text,#fff);border:1px solid var(--border,rgba(255,255,255,.15));border-radius:16px;padding:20px;margin-top:4vh}
.sfvx-modal-close{position:absolute;top:10px;inset-inline-end:10px;background:none;border:none;color:inherit;font-size:18px;cursor:pointer}
.sfvx-profile-avatars{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}
.sfvx-avatar{font-size:26px;background:rgba(255,255,255,.06);border:2px solid transparent;border-radius:12px;padding:6px 10px;cursor:pointer}
.sfvx-avatar.active{border-color:#7c3cff}
.sfvx-field-label{display:block;font-size:13px;color:var(--text-muted,#aaa);margin:10px 0 4px}
.sfvx-input{width:100%;box-sizing:border-box;padding:10px;border-radius:10px;border:1px solid var(--border,rgba(255,255,255,.2));background:rgba(0,0,0,.25);color:inherit}
.sfvx-stats-grid{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin-top:16px;text-align:center}
.sfvx-stats-grid div{background:rgba(255,255,255,.05);border-radius:10px;padding:10px 4px}
.sfvx-stats-grid strong{display:block;font-size:18px}
.sfvx-stats-grid span{font-size:11px;color:var(--text-muted,#aaa)}
.sfvx-ach-list{display:flex;flex-wrap:wrap;gap:6px}
.sfvx-ach-chip{font-size:12px;padding:6px 10px;border-radius:999px;background:rgba(255,255,255,.06)}
.sfvx-ach-chip.locked{opacity:.55}
.sfvx-recent-list{display:flex;flex-direction:column;gap:6px}
.sfvx-recent-row{display:flex;align-items:center;gap:10px;padding:6px;border-radius:10px;cursor:pointer}
.sfvx-recent-row:hover{background:rgba(255,255,255,.06)}
.sfvx-recent-row img{width:48px;height:36px;object-fit:cover;border-radius:6px}
.sfvx-recent-row span:nth-child(2){flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sfvx-note{font-size:12px;color:var(--text-muted,#aaa);margin-top:14px}
.sfvx-toast{position:fixed;bottom:24px;left:50%;transform:translate(-50%,20px);background:#7c3cff;color:#fff;padding:12px 20px;border-radius:999px;font-weight:700;z-index:10000;opacity:0;pointer-events:none;transition:opacity .25s,transform .25s;max-width:90vw;text-align:center}
.sfvx-toast.show{opacity:1;transform:translate(-50%,0)}
.sfvx-house-ad{display:flex;align-items:center;gap:12px;width:100%;padding:10px 14px}
.sfvx-house-ad img{width:84px;height:56px;object-fit:cover;border-radius:8px}
.sfvx-house-ad-icon{font-size:32px}
.sfvx-house-ad-text{flex:1;display:flex;flex-direction:column;gap:2px;text-align:start;min-width:0}
.sfvx-house-ad-text strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sfvx-house-ad-text span{font-size:12px;color:var(--text-muted,#aaa)}
.sfvx-house-ad-btn{background:#7c3cff;color:#fff;border:none;border-radius:999px;padding:10px 16px;font-weight:700;cursor:pointer;white-space:nowrap}
`;
    document.head.appendChild(style);
}

function showToast(message) {
    let box = document.getElementById("sfvxToast");
    if (!box) {
        box = document.createElement("div");
        box.id = "sfvxToast";
        box.className = "sfvx-toast";
        document.body.appendChild(box);
    }
    box.textContent = message;
    box.classList.add("show");
    clearTimeout(box._t);
    box._t = setTimeout(() => box.classList.remove("show"), 3500);
}

function updateProfileButton() {
    if (!DOM.profileButton || !window.SFVX) return;
    const profile = window.SFVX.getProfile();
    const nameEl = DOM.profileButton.querySelector(".profile-name");
    const avatarEl = DOM.profileButton.querySelector(".profile-avatar");
    if (nameEl) nameEl.textContent = profile.name || translate("profile");
    if (avatarEl) avatarEl.textContent = profile.avatar || "👤";
}

function openProfilePanel() {
    if (!window.SFVX) return;
    closeProfilePanel();
    const ar = state.currentLanguage === "ar";
    const profile = window.SFVX.getProfile();
    const stats = window.SFVX.getProfileStats();
    const achievements = window.SFVX.listAchievements();
    const played = window.SFVX.getPlayedGames();
    const recent = Object.keys(played)
        .map(id => ({ id, ...played[id] }))
        .sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0))
        .slice(0, 5);

    const overlay = document.createElement("div");
    overlay.id = "sfvxProfileOverlay";
    overlay.className = "sfvx-overlay";
    overlay.innerHTML = `
        <div class="sfvx-modal" role="dialog" aria-label="${ar ? "ملفي" : "My profile"}">
            <button class="sfvx-modal-close" type="button" aria-label="✕">✕</button>
            <h2>${ar ? "👤 ملفي" : "👤 My profile"}</h2>
            <div class="sfvx-profile-avatars">
                ${window.SFVX.AVATARS.map(a => `<button type="button" class="sfvx-avatar ${a === profile.avatar ? "active" : ""}" data-avatar="${a}">${a}</button>`).join("")}
            </div>
            <label class="sfvx-field-label">${ar ? "اسمك (يظهر في لوحة المتصدرين)" : "Your name (shown on the leaderboard)"}</label>
            <input id="sfvxProfileName" class="sfvx-input" type="text" maxlength="30"
                value="${escapeHTML(profile.name)}" placeholder="${ar ? "اكتب اسمك…" : "Type your name…"}">
            <button id="sfvxProfileSave" class="primary-button" type="button" style="width:100%;margin-top:10px;">${ar ? "حفظ" : "Save"}</button>
            <div class="sfvx-stats-grid">
                <div><strong>${stats.gamesPlayed}</strong><span>${ar ? "لعبة لعبتها" : "games played"}</span></div>
                <div><strong>${stats.totalPlays}</strong><span>${ar ? "مرة لعب" : "total plays"}</span></div>
                <div><strong>${stats.ratingsGiven}</strong><span>${ar ? "تقييم" : "ratings"}</span></div>
                <div><strong>${stats.favoritesCount}</strong><span>${ar ? "مفضلة" : "favorites"}</span></div>
                <div><strong>${stats.achievementsUnlocked}/${stats.achievementsTotal}</strong><span>${ar ? "إنجاز" : "achievements"}</span></div>
            </div>
            <h3 style="margin:14px 0 6px;">🏅 ${ar ? "إنجازاتي" : "My achievements"}</h3>
            <div class="sfvx-ach-list">${achievements.map(a => `<span class="sfvx-ach-chip ${a.unlocked ? "unlocked" : "locked"}" title="${escapeHTML(ar ? a.desc_ar : a.desc_en)}">${a.unlocked ? a.icon : "🔒"} ${escapeHTML(ar ? a.ar : a.en)}</span>`).join("")}</div>
            ${recent.length ? `<h3 style="margin:14px 0 6px;">🕐 ${ar ? "آخر ما لعبت" : "Recently played"}</h3>
            <div class="sfvx-recent-list">` + recent.map(g => `
                <div class="sfvx-recent-row" onclick="document.getElementById('sfvxProfileOverlay')?.remove(); window.SFVXPlayGame && window.SFVXPlayGame('${escapeHTML(g.id)}')">
                    ${g.thumb ? `<img src="${escapeHTML(g.thumb)}" alt="" loading="lazy">` : `<span>🎮</span>`}
                    <span>${escapeHTML(g.title || g.id)}</span>
                    <span>🔥 ${g.plays || 0}</span>
                </div>`).join("") + `</div>` : ""}
            <p class="sfvx-note">${ar ? "كل الأرقام هنا حقيقية ومن نشاطك على هذا الجهاز (وتُجمع مع باقي الزوار بعد تفعيل الباكند المجاني)." : "All numbers here are real, from your activity on this device (shared across visitors once the free backend is on)."}</p>
        </div>`;
    document.body.appendChild(overlay);
    overlay.addEventListener("click", event => { if (event.target === overlay) closeProfilePanel(); });
    overlay.querySelector(".sfvx-modal-close").addEventListener("click", closeProfilePanel);
    let chosenAvatar = profile.avatar;
    overlay.querySelectorAll(".sfvx-avatar").forEach(btn => {
        btn.addEventListener("click", () => {
            overlay.querySelectorAll(".sfvx-avatar").forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            chosenAvatar = btn.dataset.avatar;
        });
    });
    overlay.querySelector("#sfvxProfileSave").addEventListener("click", () => {
        const name = overlay.querySelector("#sfvxProfileName").value;
        window.SFVX.saveProfile(name, chosenAvatar);
        updateProfileButton();
        showToast(ar ? "✅ تم حفظ ملفك" : "✅ Profile saved");
        closeProfilePanel();
    });
    document.addEventListener("keydown", function esc(event) {
        if (event.key === "Escape") { closeProfilePanel(); document.removeEventListener("keydown", esc); }
    });
}

function closeProfilePanel() {
    document.getElementById("sfvxProfileOverlay")?.remove();
}

/* House ads: rotates the site's OWN games in the AD SPACE slot.
   No third-party ad code, no fake "reserved" text. */
let houseAdTimer = null;
function renderHouseAd() {
    const slot = document.getElementById("houseAdSlot") || document.querySelector(".ad-banner-space");
    if (!slot || !state.allGames.length) return;
    const ar = state.currentLanguage === "ar";
    const pool = [...state.allGames].sort((a, b) => getGamePlays(b.id) - getGamePlays(a.id)).slice(0, 20);
    let index = -1;
    const show = () => {
        index = (index + 1) % pool.length;
        const game = pool[index];
        if (!game) return;
        const thumb = game.thumb || game.thumbnail || game.image || "";
        slot.innerHTML = `
            <div class="sfvx-house-ad">
                ${thumb ? `<img src="${escapeHTML(thumb)}" alt="" loading="lazy">` : `<span class="sfvx-house-ad-icon">🎮</span>`}
                <div class="sfvx-house-ad-text">
                    <strong>${ar ? "جرّب من ألعابنا:" : "Try one of our games:"} ${escapeHTML(game.title || "")}</strong>
                    <span>${escapeHTML(game.category || "")} · 🔥 ${getGamePlays(game.id)} ${ar ? "لعب" : "plays"}</span>
                </div>
                <button type="button" class="sfvx-house-ad-btn" data-id="${escapeHTML(game.id)}">${ar ? "العب الآن ▶" : "Play now ▶"}</button>
            </div>`;
        slot.querySelector(".sfvx-house-ad-btn")?.addEventListener("click", event => {
            event.stopPropagation();
            playGame(event.currentTarget.dataset.id);
        });
    };
    show();
    if (houseAdTimer) clearInterval(houseAdTimer);
    houseAdTimer = setInterval(show, 12000);
}

/* =========================================================
       26. START
  ========================================================= */

  init();

});
