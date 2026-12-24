// AUTO-GENERATED from grammar.pegjs by peg-to-rust-codegen-v2.cjs
// Compilable skeleton — refine TODO markers and helper stubs as needed.
//
// Architecture: char-level recursive descent with save/restore backtracking.
// PEG ordered choice → try_parse + restore on failure.
// PEG semantic predicates → translated to Rust guards on parser state.

#![allow(unused_variables, unused_mut, unreachable_code, dead_code, clippy::needless_return)]

use serde::Serialize;

const ICANN_TLDS: &[&str] = &[
    "aaa", "aarp", "abb", "abbott", "abbvie", "abc", "able", "abogado", "abudhabi", "ac",
    "academy", "accenture", "accountant", "accountants", "aco", "actor", "ad", "ads", "adult",
    "ae", "aeg", "aero", "aetna", "af", "afl", "africa", "ag", "agakhan", "agency", "ai", "aig",
    "airbus", "airforce", "airtel", "akdn", "al", "alibaba", "alipay", "allfinanz", "allstate",
    "ally", "alsace", "alstom", "am", "amazon", "americanexpress", "americanfamily", "amex",
    "amfam", "amica", "amsterdam", "analytics", "android", "anquan", "anz", "ao", "aol",
    "apartments", "app", "apple", "aq", "aquarelle", "ar", "arab", "aramco", "archi", "army",
    "arpa", "art", "arte", "as", "asda", "asia", "associates", "at", "athleta", "attorney", "au",
    "auction", "audi", "audible", "audio", "auspost", "author", "auto", "autos", "aw", "aws", "ax",
    "axa", "az", "azure", "ba", "baby", "baidu", "banamex", "band", "bank", "bar", "barcelona",
    "barclaycard", "barclays", "barefoot", "bargains", "baseball", "basketball", "bauhaus",
    "bayern", "bb", "bbc", "bbt", "bbva", "bcg", "bcn", "bd", "be", "beats", "beauty", "beer",
    "bentley", "berlin", "best", "bestbuy", "bet", "bf", "bg", "bh", "bharti", "bi", "bible",
    "bid", "bike", "bing", "bingo", "bio", "biz", "bj", "black", "blackfriday", "blockbuster",
    "blog", "bloomberg", "blue", "bm", "bms", "bmw", "bn", "bnpparibas", "bo", "boats",
    "boehringer", "bofa", "bom", "bond", "boo", "book", "booking", "bosch", "bostik", "boston",
    "bot", "boutique", "box", "br", "bradesco", "bridgestone", "broadway", "broker", "brother",
    "brussels", "bs", "bt", "build", "builders", "business", "buy", "buzz", "bv", "bw", "by", "bz",
    "bzh", "ca", "cab", "cafe", "cal", "call", "calvinklein", "cam", "camera", "camp", "canon",
    "capetown", "capital", "capitalone", "car", "caravan", "cards", "care", "career", "careers",
    "cars", "casa", "case", "cash", "casino", "cat", "catering", "catholic", "cba", "cbn", "cbre",
    "cc", "cd", "center", "ceo", "cern", "cf", "cfa", "cfd", "cg", "ch", "chanel", "channel",
    "charity", "chase", "chat", "cheap", "chintai", "christmas", "chrome", "church", "ci",
    "cipriani", "circle", "cisco", "citadel", "citi", "citic", "city", "ck", "cl", "claims",
    "cleaning", "click", "clinic", "clinique", "clothing", "cloud", "club", "clubmed", "cm", "cn",
    "co", "coach", "codes", "coffee", "college", "cologne", "com", "commbank", "community",
    "company", "compare", "computer", "comsec", "condos", "construction", "consulting", "contact",
    "contractors", "cooking", "cool", "coop", "corsica", "country", "coupon", "coupons", "courses",
    "cpa", "cr", "credit", "creditcard", "creditunion", "cricket", "crown", "crs", "cruise",
    "cruises", "cu", "cuisinella", "cv", "cw", "cx", "cy", "cymru", "cyou", "cz", "dad", "dance",
    "data", "date", "dating", "datsun", "day", "dclk", "dds", "de", "deal", "dealer", "deals",
    "degree", "delivery", "dell", "deloitte", "delta", "democrat", "dental", "dentist", "desi",
    "design", "dev", "dhl", "diamonds", "diet", "digital", "direct", "directory", "discount",
    "discover", "dish", "diy", "dj", "dk", "dm", "dnp", "do", "docs", "doctor", "dog", "domains",
    "dot", "download", "drive", "dtv", "dubai", "dunlop", "dupont", "durban", "dvag", "dvr", "dz",
    "earth", "eat", "ec", "eco", "edeka", "edu", "education", "ee", "eg", "email", "emerck",
    "energy", "engineer", "engineering", "enterprises", "epson", "equipment", "er", "ericsson",
    "erni", "es", "esq", "estate", "et", "eu", "eurovision", "eus", "events", "exchange", "expert",
    "exposed", "express", "extraspace", "fage", "fail", "fairwinds", "faith", "family", "fan",
    "fans", "farm", "farmers", "fashion", "fast", "fedex", "feedback", "ferrari", "ferrero", "fi",
    "fidelity", "fido", "film", "final", "finance", "financial", "fire", "firestone", "firmdale",
    "fish", "fishing", "fit", "fitness", "fj", "fk", "flickr", "flights", "flir", "florist",
    "flowers", "fly", "fm", "fo", "foo", "food", "football", "ford", "forex", "forsale", "forum",
    "foundation", "fox", "fr", "free", "fresenius", "frl", "frogans", "frontier", "ftr", "fujitsu",
    "fun", "fund", "furniture", "futbol", "fyi", "ga", "gal", "gallery", "gallo", "gallup", "game",
    "games", "gap", "garden", "gay", "gb", "gbiz", "gd", "gdn", "ge", "gea", "gent", "genting",
    "george", "gf", "gg", "ggee", "gh", "gi", "gift", "gifts", "gives", "giving", "gl", "glass",
    "gle", "global", "globo", "gm", "gmail", "gmbh", "gmo", "gmx", "gn", "godaddy", "gold",
    "goldpoint", "golf", "goo", "goodyear", "goog", "google", "gop", "got", "gov", "gp", "gq",
    "gr", "grainger", "graphics", "gratis", "green", "gripe", "grocery", "group", "gs", "gt", "gu",
    "gucci", "guge", "guide", "guitars", "guru", "gw", "gy", "hair", "hamburg", "hangout", "haus",
    "hbo", "hdfc", "hdfcbank", "health", "healthcare", "help", "helsinki", "here", "hermes",
    "hiphop", "hisamitsu", "hitachi", "hiv", "hk", "hkt", "hm", "hn", "hockey", "holdings",
    "holiday", "homedepot", "homegoods", "homes", "homesense", "honda", "horse", "hospital",
    "host", "hosting", "hot", "hotels", "hotmail", "house", "how", "hr", "hsbc", "ht", "hu",
    "hughes", "hyatt", "hyundai", "ibm", "icbc", "ice", "icu", "id", "ie", "ieee", "ifm", "ikano",
    "il", "im", "imamat", "imdb", "immo", "immobilien", "in", "inc", "industries", "infiniti",
    "info", "ing", "ink", "institute", "insurance", "insure", "int", "international", "intuit",
    "investments", "io", "ipiranga", "iq", "ir", "irish", "is", "ismaili", "ist", "istanbul", "it",
    "itau", "itv", "jaguar", "java", "jcb", "je", "jeep", "jetzt", "jewelry", "jio", "jll", "jm",
    "jmp", "jnj", "jo", "jobs", "joburg", "jot", "joy", "jp", "jpmorgan", "jprs", "juegos",
    "juniper", "kaufen", "kddi", "ke", "kerryhotels", "kerryproperties", "kfh", "kg", "kh", "ki",
    "kia", "kids", "kim", "kindle", "kitchen", "kiwi", "km", "kn", "koeln", "komatsu", "kosher",
    "kp", "kpmg", "kpn", "kr", "krd", "kred", "kuokgroup", "kw", "ky", "kyoto", "kz", "la",
    "lacaixa", "lamborghini", "lamer", "lancaster", "land", "landrover", "lanxess", "lasalle",
    "lat", "latino", "latrobe", "law", "lawyer", "lb", "lc", "lds", "lease", "leclerc", "lefrak",
    "legal", "lego", "lexus", "lgbt", "li", "lidl", "life", "lifeinsurance", "lifestyle",
    "lighting", "like", "lilly", "limited", "limo", "lincoln", "link", "live", "living", "lk",
    "llc", "llp", "loan", "loans", "locker", "locus", "lol", "london", "lotte", "lotto", "love",
    "lpl", "lplfinancial", "lr", "ls", "lt", "ltd", "ltda", "lu", "lundbeck", "luxe", "luxury",
    "lv", "ly", "ma", "madrid", "maif", "maison", "makeup", "man", "management", "mango", "map",
    "market", "marketing", "markets", "marriott", "marshalls", "mattel", "mba", "mc", "mckinsey",
    "md", "me", "med", "media", "meet", "melbourne", "meme", "memorial", "men", "menu", "merck",
    "merckmsd", "mg", "mh", "miami", "microsoft", "mil", "mini", "mint", "mit", "mitsubishi", "mk",
    "ml", "mlb", "mls", "mm", "mma", "mn", "mo", "mobi", "mobile", "moda", "moe", "moi", "mom",
    "monash", "money", "monster", "mormon", "mortgage", "moscow", "moto", "motorcycles", "mov",
    "movie", "mp", "mq", "mr", "ms", "msd", "mt", "mtn", "mtr", "mu", "museum", "music", "mv",
    "mw", "mx", "my", "mz", "na", "nab", "nagoya", "name", "navy", "nba", "nc", "ne", "nec", "net",
    "netbank", "netflix", "network", "neustar", "new", "news", "next", "nextdirect", "nexus", "nf",
    "nfl", "ng", "ngo", "nhk", "ni", "nico", "nike", "nikon", "ninja", "nissan", "nissay", "nl",
    "no", "nokia", "norton", "now", "nowruz", "nowtv", "np", "nr", "nra", "nrw", "ntt", "nu",
    "nyc", "nz", "obi", "observer", "office", "okinawa", "olayan", "olayangroup", "ollo", "om",
    "omega", "one", "ong", "onion", "onl", "online", "ooo", "open", "oracle", "orange", "org",
    "organic", "origins", "osaka", "otsuka", "ott", "ovh", "pa", "page", "panasonic", "paris",
    "pars", "partners", "parts", "party", "pay", "pccw", "pe", "pet", "pf", "pfizer", "pg", "ph",
    "pharmacy", "phd", "philips", "phone", "photo", "photography", "photos", "physio", "pics",
    "pictet", "pictures", "pid", "pin", "ping", "pink", "pioneer", "pizza", "pk", "pl", "place",
    "play", "playstation", "plumbing", "plus", "pm", "pn", "pnc", "pohl", "poker", "politie",
    "porn", "post", "pr", "pramerica", "praxi", "press", "prime", "pro", "prod", "productions",
    "prof", "progressive", "promo", "properties", "property", "protection", "pru", "prudential",
    "ps", "pt", "pub", "pw", "pwc", "py", "qa", "qpon", "quebec", "quest", "racing", "radio", "re",
    "read", "realestate", "realtor", "realty", "recipes", "red", "redstone", "redumbrella",
    "rehab", "reise", "reisen", "reit", "reliance", "ren", "rent", "rentals", "repair", "report",
    "republican", "rest", "restaurant", "review", "reviews", "rexroth", "rich", "richardli",
    "ricoh", "ril", "rio", "rip", "ro", "rocks", "rodeo", "rogers", "room", "rs", "rsvp", "ru",
    "rugby", "ruhr", "run", "rw", "rwe", "ryukyu", "sa", "saarland", "safe", "safety", "sakura",
    "sale", "salon", "samsclub", "samsung", "sandvik", "sandvikcoromant", "sanofi", "sap", "sarl",
    "sas", "save", "saxo", "sb", "sbi", "sbs", "sc", "scb", "schaeffler", "schmidt",
    "scholarships", "school", "schule", "schwarz", "science", "scot", "sd", "se", "search", "seat",
    "secure", "security", "seek", "select", "sener", "services", "seven", "sew", "sex", "sexy",
    "sfr", "sg", "sh", "shangrila", "sharp", "shell", "shia", "shiksha", "shoes", "shop",
    "shopping", "shouji", "show", "si", "silk", "sina", "singles", "site", "sj", "sk", "ski",
    "skin", "sky", "skype", "sl", "sling", "sm", "smart", "smile", "sn", "sncf", "so", "soccer",
    "social", "softbank", "software", "sohu", "solar", "solutions", "song", "sony", "soy", "spa",
    "space", "sport", "spot", "sr", "srl", "ss", "st", "stada", "staples", "star", "statebank",
    "statefarm", "stc", "stcgroup", "stockholm", "storage", "store", "stream", "studio", "study",
    "style", "su", "sucks", "supplies", "supply", "support", "surf", "surgery", "suzuki", "sv",
    "swatch", "swiss", "sx", "sy", "sydney", "systems", "sz", "tab", "taipei", "talk", "taobao",
    "target", "tatamotors", "tatar", "tattoo", "tax", "taxi", "tc", "tci", "td", "tdk", "team",
    "tech", "technology", "tel", "temasek", "tennis", "teva", "tf", "tg", "th", "thd", "theater",
    "theatre", "tiaa", "tickets", "tienda", "tips", "tires", "tirol", "tj", "tjmaxx", "tjx", "tk",
    "tkmaxx", "tl", "tm", "tmall", "tn", "to", "today", "tokyo", "tools", "top", "toray",
    "toshiba", "total", "tours", "town", "toyota", "toys", "tr", "trade", "trading", "training",
    "travel", "travelers", "trust", "trv", "tt", "tube", "tui", "tunes", "tushu", "tv", "tvs",
    "tw", "tz", "ua", "ubank", "ubs", "ug", "uk", "unicom", "university", "uno", "uol", "ups",
    "us", "uy", "uz", "va", "vacations", "vana", "vanguard", "vc", "ve", "vegas", "ventures",
    "verisign", "versicherung", "vet", "vg", "vi", "viajes", "video", "vig", "viking", "villas",
    "vin", "vip", "virgin", "visa", "vision", "viva", "vivo", "vlaanderen", "vn", "vodka", "volvo",
    "vote", "voting", "voto", "voyage", "vu", "wales", "walmart", "walter", "wang", "wanggou",
    "watch", "watches", "weather", "weatherchannel", "webcam", "weber", "website", "wed",
    "wedding", "weibo", "weir", "wf", "whoswho", "wien", "wiki", "williamhill", "win", "windows",
    "wine", "winners", "wme", "wolterskluwer", "woodside", "work", "works", "world", "wow", "ws",
    "wtc", "wtf", "xbox", "xerox", "xihuan", "xin", "xxx", "xyz", "yachts", "yahoo", "yamaxun",
    "yandex", "ye", "yodobashi", "yoga", "yokohama", "you", "youtube", "yt", "yun", "zappos",
    "zara", "zero", "zip", "zm", "zone", "zuerich", "zw",
];

// Non-ASCII code point ranges of Unicode general category P (Unicode 17, as Node's `\p{P}`).
const NON_ASCII_PUNCTUATION: &[(u32, u32)] = &[
    (0x00A1, 0x00A1), (0x00A7, 0x00A7), (0x00AB, 0x00AB), (0x00B6, 0x00B7), (0x00BB, 0x00BB),
    (0x00BF, 0x00BF), (0x037E, 0x037E), (0x0387, 0x0387), (0x055A, 0x055F), (0x0589, 0x058A),
    (0x05BE, 0x05BE), (0x05C0, 0x05C0), (0x05C3, 0x05C3), (0x05C6, 0x05C6), (0x05F3, 0x05F4),
    (0x0609, 0x060A), (0x060C, 0x060D), (0x061B, 0x061B), (0x061D, 0x061F), (0x066A, 0x066D),
    (0x06D4, 0x06D4), (0x0700, 0x070D), (0x07F7, 0x07F9), (0x0830, 0x083E), (0x085E, 0x085E),
    (0x0964, 0x0965), (0x0970, 0x0970), (0x09FD, 0x09FD), (0x0A76, 0x0A76), (0x0AF0, 0x0AF0),
    (0x0C77, 0x0C77), (0x0C84, 0x0C84), (0x0DF4, 0x0DF4), (0x0E4F, 0x0E4F), (0x0E5A, 0x0E5B),
    (0x0F04, 0x0F12), (0x0F14, 0x0F14), (0x0F3A, 0x0F3D), (0x0F85, 0x0F85), (0x0FD0, 0x0FD4),
    (0x0FD9, 0x0FDA), (0x104A, 0x104F), (0x10FB, 0x10FB), (0x1360, 0x1368), (0x1400, 0x1400),
    (0x166E, 0x166E), (0x169B, 0x169C), (0x16EB, 0x16ED), (0x1735, 0x1736), (0x17D4, 0x17D6),
    (0x17D8, 0x17DA), (0x1800, 0x180A), (0x1944, 0x1945), (0x1A1E, 0x1A1F), (0x1AA0, 0x1AA6),
    (0x1AA8, 0x1AAD), (0x1B4E, 0x1B4F), (0x1B5A, 0x1B60), (0x1B7D, 0x1B7F), (0x1BFC, 0x1BFF),
    (0x1C3B, 0x1C3F), (0x1C7E, 0x1C7F), (0x1CC0, 0x1CC7), (0x1CD3, 0x1CD3), (0x2010, 0x2027),
    (0x2030, 0x2043), (0x2045, 0x2051), (0x2053, 0x205E), (0x207D, 0x207E), (0x208D, 0x208E),
    (0x2308, 0x230B), (0x2329, 0x232A), (0x2768, 0x2775), (0x27C5, 0x27C6), (0x27E6, 0x27EF),
    (0x2983, 0x2998), (0x29D8, 0x29DB), (0x29FC, 0x29FD), (0x2CF9, 0x2CFC), (0x2CFE, 0x2CFF),
    (0x2D70, 0x2D70), (0x2E00, 0x2E2E), (0x2E30, 0x2E4F), (0x2E52, 0x2E5D), (0x3001, 0x3003),
    (0x3008, 0x3011), (0x3014, 0x301F), (0x3030, 0x3030), (0x303D, 0x303D), (0x30A0, 0x30A0),
    (0x30FB, 0x30FB), (0xA4FE, 0xA4FF), (0xA60D, 0xA60F), (0xA673, 0xA673), (0xA67E, 0xA67E),
    (0xA6F2, 0xA6F7), (0xA874, 0xA877), (0xA8CE, 0xA8CF), (0xA8F8, 0xA8FA), (0xA8FC, 0xA8FC),
    (0xA92E, 0xA92F), (0xA95F, 0xA95F), (0xA9C1, 0xA9CD), (0xA9DE, 0xA9DF), (0xAA5C, 0xAA5F),
    (0xAADE, 0xAADF), (0xAAF0, 0xAAF1), (0xABEB, 0xABEB), (0xFD3E, 0xFD3F), (0xFE10, 0xFE19),
    (0xFE30, 0xFE52), (0xFE54, 0xFE61), (0xFE63, 0xFE63), (0xFE68, 0xFE68), (0xFE6A, 0xFE6B),
    (0xFF01, 0xFF03), (0xFF05, 0xFF0A), (0xFF0C, 0xFF0F), (0xFF1A, 0xFF1B), (0xFF1F, 0xFF20),
    (0xFF3B, 0xFF3D), (0xFF3F, 0xFF3F), (0xFF5B, 0xFF5B), (0xFF5D, 0xFF5D), (0xFF5F, 0xFF65),
    (0x10100, 0x10102), (0x1039F, 0x1039F), (0x103D0, 0x103D0), (0x1056F, 0x1056F),
    (0x10857, 0x10857), (0x1091F, 0x1091F), (0x1093F, 0x1093F), (0x10A50, 0x10A58),
    (0x10A7F, 0x10A7F), (0x10AF0, 0x10AF6), (0x10B39, 0x10B3F), (0x10B99, 0x10B9C),
    (0x10D6E, 0x10D6E), (0x10EAD, 0x10EAD), (0x10ED0, 0x10ED0), (0x10F55, 0x10F59),
    (0x10F86, 0x10F89), (0x11047, 0x1104D), (0x110BB, 0x110BC), (0x110BE, 0x110C1),
    (0x11140, 0x11143), (0x11174, 0x11175), (0x111C5, 0x111C8), (0x111CD, 0x111CD),
    (0x111DB, 0x111DB), (0x111DD, 0x111DF), (0x11238, 0x1123D), (0x112A9, 0x112A9),
    (0x113D4, 0x113D5), (0x113D7, 0x113D8), (0x1144B, 0x1144F), (0x1145A, 0x1145B),
    (0x1145D, 0x1145D), (0x114C6, 0x114C6), (0x115C1, 0x115D7), (0x11641, 0x11643),
    (0x11660, 0x1166C), (0x116B9, 0x116B9), (0x1173C, 0x1173E), (0x1183B, 0x1183B),
    (0x11944, 0x11946), (0x119E2, 0x119E2), (0x11A3F, 0x11A46), (0x11A9A, 0x11A9C),
    (0x11A9E, 0x11AA2), (0x11B00, 0x11B09), (0x11BE1, 0x11BE1), (0x11C41, 0x11C45),
    (0x11C70, 0x11C71), (0x11EF7, 0x11EF8), (0x11F43, 0x11F4F), (0x11FFF, 0x11FFF),
    (0x12470, 0x12474), (0x12FF1, 0x12FF2), (0x16A6E, 0x16A6F), (0x16AF5, 0x16AF5),
    (0x16B37, 0x16B3B), (0x16B44, 0x16B44), (0x16D6D, 0x16D6F), (0x16E97, 0x16E9A),
    (0x16FE2, 0x16FE2), (0x1BC9F, 0x1BC9F), (0x1DA87, 0x1DA8B), (0x1E5FF, 0x1E5FF),
    (0x1E95E, 0x1E95F),
];

fn is_unicode_punctuation(c: char) -> bool {
    if c.is_ascii() {
        return c.is_ascii_punctuation() && !matches!(c, '$' | '+' | '<' | '=' | '>' | '^' | '`' | '|' | '~');
    }
    let cp = c as u32;
    let i = NON_ASCII_PUNCTUATION.partition_point(|&(_, hi)| hi < cp);
    NON_ASCII_PUNCTUATION.get(i).is_some_and(|&(lo, _)| lo <= cp)
}

// Port of tldts-core `isValidHostname` (lengths in UTF-16 code units, as in JS)
fn is_valid_hostname(host: &str) -> bool {
    let valid = |c: char| c.is_ascii_alphanumeric() || !c.is_ascii();
    let len: usize = host.chars().map(char::len_utf16).sum();
    let Some(first) = host.chars().next() else { return false };
    if len > 255 || !(valid(first) || first == '.' || first == '_') {
        return false;
    }
    let mut label_len = 0;
    let mut last = None;
    for c in host.chars() {
        if c == '.' {
            if label_len > 63 || matches!(last, Some('.' | '-' | '_')) {
                return false;
            }
            label_len = 0;
        } else if valid(c) || c == '-' || c == '_' {
            label_len += c.len_utf16();
        } else {
            return false;
        }
        last = Some(c);
    }
    label_len <= 63 && last != Some('-')
}

fn is_valid_autolink_tld(url: &str) -> bool {
    let s = url.strip_prefix("mailto:").unwrap_or(url);
    let s = if let Some(after) = s.strip_prefix("//") { after }
            else if let Some(idx) = s.find("://") { &s[idx + 3..] }
            else { s };
    let s = if let Some(idx) = s.find('@') { &s[idx + 1..] } else { s };
    let host = s.split(|c: char| c == ':' || c == '/' || c == '?' || c == '#').next().unwrap_or(s);

    if host.eq_ignore_ascii_case("localhost") { return true; }

    let segments: Vec<&str> = host.split('.').collect();
    if segments.len() == 4 && segments.iter().all(|s| !s.is_empty() && s.chars().all(|c| c.is_ascii_digit())) {
        return true;
    }

    if !is_valid_hostname(host) { return false; }

    if let Some(tld_str) = host.rsplit('.').next() {
        if tld_str.is_empty() { return false; }
        let tld_lower: String = tld_str.to_ascii_lowercase();
        ICANN_TLDS.binary_search(&tld_lower.as_str()).is_ok()
    } else {
        false
    }
}

// ─── AST Types ───────────────────────────────────────────────────────
// Matches @rocket.chat/message-parser definitions.ts exactly.
// serde(tag = "type") + rename = JSON discriminant field.

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "type")]
pub enum Node {
    #[serde(rename = "PARAGRAPH")]
    Paragraph { value: Vec<Inline> },
    #[serde(rename = "HEADING")]
    Heading { value: Vec<Inline>, level: u8 },
    #[serde(rename = "CODE")]
    Code { value: Vec<CodeLine>, language: Option<String> },
    #[serde(rename = "BIG_EMOJI")]
    BigEmoji { value: Vec<Inline> },
    #[serde(rename = "ORDERED_LIST")]
    OrderedList { value: Vec<ListItem> },
    #[serde(rename = "UNORDERED_LIST")]
    UnorderedList { value: Vec<ListItem> },
    #[serde(rename = "TASKS")]
    Tasks { value: Vec<TaskItem> },
    #[serde(rename = "QUOTE")]
    Quote { value: Vec<Node> },
    #[serde(rename = "KATEX")]
    Katex { value: String },
    #[serde(rename = "LINE_BREAK")]
    LineBreak,
    #[serde(rename = "HORIZONTAL_RULE")]
    HorizontalRule { #[serde(skip_serializing_if = "Option::is_none")] fallback: Option<(usize, usize)> },
    #[serde(rename = "TABLE")]
    Table { value: TableValue, #[serde(skip_serializing_if = "Option::is_none")] fallback: Option<(usize, usize)> },
    #[serde(rename = "SPOILER_BLOCK")]
    SpoilerBlock { value: Vec<Node> },
}

#[derive(Debug, Clone, Serialize)]
pub struct TableValue {
    pub header: Vec<TableCell>,
    pub rows: Vec<TableRow>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "type", rename = "TABLE_ROW")]
pub struct TableRow {
    pub value: Vec<TableCell>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "type", rename = "TABLE_CELL")]
pub struct TableCell {
    pub value: Vec<Inline>,
    pub align: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "type")]
pub enum Inline {
    #[serde(rename = "PLAIN_TEXT")]
    Plain { value: String },
    #[serde(rename = "BOLD")]
    Bold { value: Vec<Inline> },
    #[serde(rename = "ITALIC")]
    Italic { value: Vec<Inline> },
    #[serde(rename = "STRIKE")]
    Strike { value: Vec<Inline> },
    #[serde(rename = "INLINE_CODE")]
    InlineCode { value: Box<Inline> },
    #[serde(rename = "EMOJI")]
    EmojiUnicode { #[serde(skip_serializing)] value: (), unicode: String },
    #[serde(rename = "EMOJI")]
    EmojiShortCode { value: Box<Inline>, #[serde(rename = "shortCode")] short_code: String },
    #[serde(rename = "MENTION_USER")]
    MentionUser { value: Box<Inline> },
    #[serde(rename = "MENTION_CHANNEL")]
    MentionChannel { value: Box<Inline> },
    #[serde(rename = "LINK")]
    Link { value: LinkValue },
    #[serde(rename = "IMAGE")]
    Image { value: ImageValue },
    #[serde(rename = "INLINE_KATEX")]
    InlineKatex { value: String },
    #[serde(rename = "TIMESTAMP")]
    Timestamp { value: TimestampValue, #[serde(skip_serializing_if = "Option::is_none")] fallback: Option<(usize, usize)> },
    #[serde(rename = "COLOR")]
    Color { value: ColorValue },
    #[serde(rename = "SPOILER")]
    Spoiler { value: Vec<Inline> },
}

#[derive(Debug, Clone, Serialize)]
pub struct LinkValue {
    pub src: Box<Inline>,
    pub label: Vec<Inline>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ImageValue {
    pub src: Box<Inline>,
    pub label: Box<Inline>,
}

#[derive(Debug, Clone, Serialize)]
pub struct TimestampValue {
    pub timestamp: String,
    pub format: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct ColorValue {
    pub r: u8,
    pub g: u8,
    pub b: u8,
    pub a: u8,
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "type", rename = "CODE_LINE")]
pub struct CodeLine {
    pub value: Box<Inline>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "type", rename = "LIST_ITEM")]
pub struct ListItem {
    pub value: Vec<Inline>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub number: Option<usize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub nested: Option<Vec<NestedList>>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(untagged)]
pub enum NestedList {
    Ordered(Node),
    Unordered(Node),
    Tasks(Node),
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "type", rename = "TASK")]
pub struct TaskItem {
    pub value: Vec<Inline>,
    pub status: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub nested: Option<Vec<NestedList>>,
}

// ─── Event-based AST Construction ───────────────────────────────────

#[derive(Debug, Clone)]
enum GreenEvent {
    Start(SK),
    Finish(SK),
    LeafText(usize, usize),
    LeafStr(SK, usize, usize),
    LeafEmoji(String, String),
    LeafEmojiStatic(usize, usize, &'static str),
    LeafUnicodeEmoji(usize, usize),
    LeafLineBreak,
    LeafHorizontalRule(usize, usize),
    DataStr(String),
    DataU8(u8),
}

#[derive(Debug, Clone, Copy, PartialEq)]
#[repr(u8)]
enum SK {
    Paragraph, Heading, Code, BigEmoji, OrderedList, UnorderedList,
    Tasks, Quote, Katex, LineBreak, HorizontalRule, SpoilerBlock, Table,
    TableRow, TableCell, CodeLine, ListItem, TaskItem, NestedListLine,
    Bold, Italic, Strike, InlineCode, EmojiUnicode, EmojiShortCode,
    MentionUser, MentionChannel, Link, Image, InlineKatex, Timestamp,
    Color, Spoiler, Plain,
}

// ─── Parser Config ───────────────────────────────────────────────────

#[derive(Debug, Clone)]
pub struct ParserConfig {
    pub colors: bool,
    pub emoticons: bool,
    pub katex_dollar: bool,
    pub katex_parenthesis: bool,
    pub custom_domains: Vec<String>,
}

impl Default for ParserConfig {
    fn default() -> Self {
        Self {
            colors: false,
            emoticons: true,
            katex_dollar: false,
            katex_parenthesis: false,
            custom_domains: Vec::new(),
        }
    }
}

// ─── Parser ──────────────────────────────────────────────────────────

pub struct Parser<'a> {
    input: &'a str,
    pos: usize,
    config: ParserConfig,
    skip_bold: bool,
    skip_italic: bool,
    skip_strikethrough: bool,
    skip_references: bool,
    domain_underscore: bool,
    domain_unicode: bool,
    code_fence: String,
    events: Vec<GreenEvent>,
    // Line-level hint flags: precomputed once per line to skip O(n) lookaheads
    line_has_at: bool,       // '@' in remaining line → email/mention possible
    line_has_dot: bool,      // '.' in remaining line → URL possible
    line_has_colon_slash: bool, // '://' in remaining line → URL scheme possible
    line_has_underscore: bool,  // '_' in remaining line → italic/emphasis possible
    line_has_hash: bool,     // '#' in remaining line → channel mention possible
}

impl<'a> Parser<'a> {
    pub fn new(input: &'a str, config: ParserConfig) -> Self {
        Self {
            input, pos: 0, config,
            skip_bold: false, skip_italic: false,
            skip_strikethrough: false, skip_references: false, domain_underscore: false, domain_unicode: false,
            code_fence: String::new(),
            events: Vec::with_capacity(64),
            line_has_at: false, line_has_dot: false,
            line_has_colon_slash: false, line_has_underscore: false,
            line_has_hash: false,
        }
    }

    fn scan_line_hints(&mut self) {
        let bytes = self.input.as_bytes();
        let start = self.pos;
        let end = bytes[start..].iter().position(|&b| b == b'\n').map_or(bytes.len(), |i| start + i);
        let line = &bytes[start..end];
        let mut has_at = false;
        let mut has_dot = false;
        let mut has_colon_slash = false;
        let mut has_underscore = false;
        let mut has_hash = false;
        let len = line.len();
        for i in 0..len {
            match line[i] {
                b'@' => has_at = true,
                b'.' => has_dot = true,
                b'_' => has_underscore = true,
                b'#' => has_hash = true,
                b':' if i + 2 < len && line[i + 1] == b'/' && line[i + 2] == b'/' => has_colon_slash = true,
                _ => {}
            }
        }
        self.line_has_at = has_at;
        self.line_has_dot = has_dot;
        self.line_has_colon_slash = has_colon_slash;
        self.line_has_underscore = has_underscore;
        self.line_has_hash = has_hash;
    }

    // ── Primitives ───────────────────────────────────────────────────

    #[inline(always)]
    fn remaining(&self) -> &'a str { &self.input[self.pos..] }
    #[inline(always)]
    fn at_end(&self) -> bool { self.pos >= self.input.len() }

    #[inline(always)]
    fn peek_char(&self) -> Option<char> {
        let bytes = self.input.as_bytes();
        if self.pos >= bytes.len() { return None; }
        let b = bytes[self.pos];
        if b < 128 { Some(b as char) } else { self.input[self.pos..].chars().next() }
    }

    #[inline(always)]
    fn peek_byte(&self) -> Option<u8> {
        self.input.as_bytes().get(self.pos).copied()
    }

    #[inline(always)]
    fn advance(&mut self, n: usize) { self.pos += n; }

    fn expect_str(&mut self, s: &str) -> Option<&'a str> {
        let bytes = self.input.as_bytes();
        let sb = s.as_bytes();
        let end = self.pos + sb.len();
        if end <= bytes.len() && bytes[self.pos..end] == *sb {
            let start = self.pos;
            self.pos = end;
            Some(&self.input[start..end])
        } else {
            None
        }
    }

    fn any_char(&mut self) -> Option<char> {
        let bytes = self.input.as_bytes();
        if self.pos >= bytes.len() { return None; }
        let b = bytes[self.pos];
        if b == b'\n' || b == b'\r' { return None; }
        if b < 128 {
            self.pos += 1;
            Some(b as char)
        } else {
            let c = self.input[self.pos..].chars().next()?;
            self.pos += c.len_utf8();
            Some(c)
        }
    }

    fn try_parse<T>(&mut self, f: impl FnOnce(&mut Self) -> Option<T>) -> Option<T> {
        let saved = self.pos;
        let sb = self.skip_bold;
        let si = self.skip_italic;
        let ss = self.skip_strikethrough;
        let sr = self.skip_references;
        let ev = self.events.len();
        match f(self) {
            Some(v) => Some(v),
            None => {
                self.pos = saved;
                self.skip_bold = sb;
                self.skip_italic = si;
                self.skip_strikethrough = ss;
                self.skip_references = sr;
                self.events.truncate(ev);
                None
            }
        }
    }

    fn lookahead<T>(&mut self, f: impl FnOnce(&mut Self) -> Option<T>) -> Option<T> {
        let saved = self.pos;
        let ev = self.events.len();
        let result = f(self);
        self.pos = saved;
        self.events.truncate(ev);
        result
    }

    fn negative_lookahead<T>(&mut self, f: impl FnOnce(&mut Self) -> Option<T>) -> Option<()> {
        let saved = self.pos;
        let ev = self.events.len();
        let result = f(self);
        self.pos = saved;
        self.events.truncate(ev);
        if result.is_some() { None } else { Some(()) }
    }

    fn consume_while(&mut self, pred: impl Fn(char) -> bool) -> &'a str {
        let start = self.pos;
        let bytes = self.input.as_bytes();
        while self.pos < bytes.len() {
            let b = bytes[self.pos];
            if b < 128 {
                if !pred(b as char) { break; }
                self.pos += 1;
            } else {
                let c = unsafe { self.input.get_unchecked(self.pos..) }.chars().next().unwrap();
                if !pred(c) { break; }
                self.pos += c.len_utf8();
            }
        }
        &self.input[start..self.pos]
    }

    fn consume_while1(&mut self, pred: impl Fn(char) -> bool) -> Option<&'a str> {
        let s = self.consume_while(pred);
        if s.is_empty() { None } else { Some(s) }
    }

    fn parse_end_of_line(&mut self) -> Option<()> {
        let bytes = self.input.as_bytes();
        if self.pos >= bytes.len() { return None; }
        match bytes[self.pos] {
            b'\n' => { self.pos += 1; Some(()) }
            b'\r' => {
                self.pos += 1;
                if self.pos < bytes.len() && bytes[self.pos] == b'\n' { self.pos += 1; }
                Some(())
            }
            _ => None,
        }
    }

    fn is_space(c: char) -> bool {
        c == ' ' || c == '\t' || c == '\u{a0}'
    }

    // ── Event emission ──────────────────────────────────────────────

    fn start_node(&mut self, kind: SK) {
        self.events.push(GreenEvent::Start(kind));
    }

    fn finish_node(&mut self, kind: SK) {
        self.events.push(GreenEvent::Finish(kind));
    }

    fn emit_text(&mut self, start: usize, end: usize) {
        if start < end {
            self.events.push(GreenEvent::LeafText(start, end));
        }
    }

    fn emit_leaf(&mut self, kind: SK, start: usize, end: usize) {
        self.events.push(GreenEvent::LeafStr(kind, start, end));
    }

    fn emit_data_str(&mut self, s: String) {
        self.events.push(GreenEvent::DataStr(s));
    }

    fn emit_data_u8(&mut self, v: u8) {
        self.events.push(GreenEvent::DataU8(v));
    }


    // ── Char-level helpers (from SKIP_RULES) ─────────────────────────

    fn parse_whitespace(&mut self) -> Option<()> {
        let s = self.pos;
        self.consume_while1(Self::is_space)?;
        self.emit_text(s, self.pos);
        Some(())
    }

    fn parse_space(&mut self) -> Option<char> {
        let c = self.peek_char()?;
        if Self::is_space(c) { self.advance(c.len_utf8()); Some(c) } else { None }
    }

    fn parse_any(&mut self) -> Option<()> {
        let s = self.pos;
        self.any_char()?;
        self.emit_text(s, self.pos);
        Some(())
    }

    fn parse_digit(&mut self) -> Option<char> {
        let c = self.peek_char()?;
        if c.is_ascii_digit() { self.advance(1); Some(c) } else { None }
    }

    fn parse_digits(&mut self) -> Option<&'a str> {
        self.consume_while1(|c| c.is_ascii_digit())
    }

    fn parse_n_digits(&mut self, n: usize) -> Option<String> {
        let start = self.pos;
        for _ in 0..n {
            self.parse_digit()?;
        }
        Some(self.input[start..self.pos].to_string())
    }

    fn parse_hex_digit(&mut self) -> Option<char> {
        let c = self.peek_char()?;
        if c.is_ascii_hexdigit() { self.advance(1); Some(c) } else { None }
    }

    fn parse_alpha_digit(&mut self) -> Option<char> {
        let c = self.peek_char()?;
        if c.is_ascii_alphanumeric() { self.advance(1); Some(c) } else { None }
    }

    fn parse_alpha_numeric_char(&mut self) -> Option<char> {
        let c = self.peek_char()?;
        if c.is_ascii_alphanumeric() || (c > '\u{7f}' && c != '\u{a0}') { self.advance(c.len_utf8()); Some(c) } else { None }
    }

    // UTF8NamesValidation generated from grammar AST

    fn parse_plain_run(&mut self) -> Option<()> {
        let s = self.pos;
        self.consume_while1(|c| !matches!(c, '*' | '_' | '~' | '\x60' | ':' | '\n' | '<' | '[' | ']' | '!' | ' ' | '\t' | '\u{a0}' | '(' | ')' | '\\' | '|'))?;
        self.emit_text(s, self.pos);
        Some(())
    }

    fn parse_bold_plain_run(&mut self) -> Option<()> {
        let s = self.pos;
        self.consume_while1(|c| c != '\n' && c != '*' && c != ' ' && c != '_' && c != '~' && c != '\u{a0}')?;
        self.emit_text(s, self.pos);
        Some(())
    }

    fn parse_any_bold(&mut self) -> Option<()> {
        let s = self.pos;
        let c = self.peek_char()?;
        if c != '\n' && c != '*' && c != ' ' { self.advance(c.len_utf8()); self.emit_text(s, self.pos); Some(()) } else { None }
    }

    fn parse_italic_plain_run(&mut self) -> Option<()> {
        let s = self.pos;
        self.consume_while1(|c| c != '\n' && c != '_' && c != ' ' && c != '\u{a0}' && c != '*' && c != '~')?;
        self.emit_text(s, self.pos);
        Some(())
    }

    fn parse_any_italic(&mut self) -> Option<()> {
        let s = self.pos;
        let c = self.peek_char()?;
        if c != '\n' && c != '_' && c != ' ' { self.advance(c.len_utf8()); self.emit_text(s, self.pos); Some(()) } else { None }
    }

    fn parse_strike_plain_run(&mut self) -> Option<()> {
        let s = self.pos;
        self.consume_while1(|c| c != '\n' && c != '~' && c != ' ' && c != '\u{a0}' && c != '*' && c != '_')?;
        self.emit_text(s, self.pos);
        Some(())
    }

    fn parse_strike_plain_run_full(&mut self) -> Option<()> {
        let s = self.pos;
        self.consume_while1(|c| {
            c != '\n' && c != '~' && c != ' ' && c != '*' && c != '_'
            && c != ':' && c != '\x60' && c != '@' && c != '#'
            && c != '[' && c != ']' && c != '\\' && c != '<' && c != '!' && c != '|'
            && !Self::is_standalone_emoji(c as u32)
            && !Self::is_text_presentation_emoji(c as u32)
            && !Self::is_regional_indicator(c as u32)
            && c as u32 != 0x1F3F4
        })?;
        self.emit_text(s, self.pos);
        Some(())
    }

    fn parse_any_strike(&mut self) -> Option<()> {
        let s = self.pos;
        let c = self.peek_char()?;
        if c != '\n' && c != '~' && c != ' ' { self.advance(c.len_utf8()); self.emit_text(s, self.pos); Some(()) } else { None }
    }

    // Inline: scan line hints once, then loop InlineItemPattern / Any
    fn parse_inline(&mut self) -> Option<()> {
        self.scan_line_hints();
        if self.try_parse(|p| { p.parse_inline_item_pattern()?; Some(()) }).is_some() {
        } else if self.parse_any().is_some() {
        } else {
            return None;
        }
        loop {
            if self.try_parse(|p| { p.parse_inline_item_pattern()?; Some(()) }).is_some() {
                continue;
            }
            if self.parse_any().is_some() {
                continue;
            }
            break;
        }
        self.try_parse(|p| { p.parse_end_of_line()?; Some(()) });
        Some(())
    }

    /// PEG rule: InlineItemPattern -> Inline (ordered choice: dispatched rules, then InlineItemNonAlphaSlowPath)
    fn parse_inline_item_pattern(&mut self) -> Option<()> {
        if self.try_parse(|p| p.parse_inline_item_dispatch()).is_some() {
            return Some(());
        }
        self.parse_inline_item_non_alpha_slow_path()
    }

    // Optimized first-char dispatch via match — O(1) instead of if-else chain
    fn parse_inline_item_dispatch(&mut self) -> Option<()> {
        let c = self.peek_char()?;
        match c {
            ' ' | '\t' | '\u{a0}' => { self.parse_whitespace()?; }
            '\\' => {
                if self.try_parse(|p| { p.parse_escaped_timestamp_rules()?; Some(()) }).is_some() {}
                else if self.try_parse(|p| { p.parse_katex_inline()?; Some(()) }).is_some() {}
                else { self.parse_escaped()?; }
            }
            '[' => { self.parse_maybe_references()?; }
            '<' => {
                if self.try_parse(|p| { p.parse_timestamp_rules()?; Some(()) }).is_some() {}
                else if self.try_parse(|p| { p.parse_maybe_references()?; Some(()) }).is_some() {}
                else { self.parse_inline_emoticon()?; }
            }
            '!' => { self.parse_image()?; }
            '|' => { self.parse_spoiler()?; }
            '@' => { self.parse_user_mention_direct()?; }
            '\x60' => { self.parse_inline_code()?; }
            '+' => {
                if self.try_parse(|p| { p.parse_autolinked_phone()?; Some(()) }).is_some() {}
                else if self.try_parse(|p| { p.parse_autolinked_email()?; Some(()) }).is_some() {}
                else { self.parse_plain_run()?; }
            }
            '$' => { self.parse_katex_inline()?; }
            ':' => {
                if self.try_parse(|p| { p.parse_inline_emoji()?; Some(()) }).is_some() {}
                else if self.try_parse(|p| { p.parse_inline_emoticon()?; Some(()) }).is_some() {}
                else { self.parse_channel_mention()?; }
            }
            '*' => {
                if self.try_parse(|p| { p.parse_emphasis_with_whitespace()?; Some(()) }).is_some() {}
                else if self.try_parse(|p| { p.parse_emphasis()?; Some(()) }).is_some() {}
                else { self.parse_inline_emoticon()?; }
            }
            '~' => {
                if self.try_parse(|p| { p.parse_emphasis_with_whitespace()?; Some(()) }).is_some() {}
                else { self.parse_emphasis()?; }
            }
            '-' => {
                if self.try_parse(|p| { p.parse_plain_run_before_emoticon()?; Some(()) }).is_some() {}
                else { self.parse_inline_emoticon()?; }
            }
            '_' => {
                if self.try_parse(|p| { p.parse_plain_underscore_then_domain()?; Some(()) }).is_some() {}
                else if self.try_parse(|p| { p.parse_emphasis_with_whitespace()?; Some(()) }).is_some() {}
                else { self.parse_emphasis()?; }
            }
            '#' => {
                if self.try_parse(|p| { p.parse_channel_mention()?; Some(()) }).is_some() {}
                else if self.try_parse(|p| { p.parse_inline_emoticon()?; Some(()) }).is_some() {}
                else { self.parse_plain_run()?; }
            }
            ';' | '=' | '>' | '\'' | '%' => {
                if self.try_parse(|p| { p.parse_inline_emoticon()?; Some(()) }).is_some() {}
                else { self.parse_plain_run()?; }
            }
            '(' => { self.parse_inline_emoticon()?; }
            'B' | 'D' | 'O' | 'X' | 'b' | 'd' | 'o' | 'x' | '0' | '8' => {
                // Alpha/digit that can start emoticons
                if self.try_parse(|p| { p.parse_inline_emoticon()?; Some(()) }).is_some() {}
                else { self.parse_inline_item_alpha_path()?; }
            }
            'c' => {
                // 'c' can start "color:#..."
                if self.try_parse(|p| { p.parse_color()?; Some(()) }).is_some() {}
                else { self.parse_inline_item_alpha_path()?; }
            }
            'a'..='z' | 'A'..='Z' | '1'..='7' | '9' => {
                // Most common: alpha chars → reduced 5-rule path
                self.parse_inline_item_alpha_path()?;
            }
            // Non-ASCII or remaining punct: InlineItemNonAlphaSlowPath
            _ => return None,
        }
        Some(())
    }

    // Alpha path with line-level hint guards: skip O(n) lookaheads when target char absent
    fn parse_inline_item_alpha_path(&mut self) -> Option<()> {
        // Email needs '@' on this line
        if self.line_has_at {
            if self.try_parse(|p| { p.parse_autolinked_email()?; Some(()) }).is_some() {
                return Some(());
            }
        }
        // URL needs '://' or '.' on this line
        if self.line_has_colon_slash || self.line_has_dot {
            if self.try_parse(|p| { p.parse_autolinked_url()?; Some(()) }).is_some() {
                return Some(());
            }
        }
        // Emphasis (word_ italic) needs '_' on this line
        if self.line_has_underscore {
            if self.try_parse(|p| { p.parse_emphasis()?; Some(()) }).is_some() {
                return Some(());
            }
        }
        // Channel mention (text#channel) needs '#' on this line
        if self.line_has_hash {
            if self.try_parse(|p| { p.parse_channel_mention()?; Some(()) }).is_some() {
                return Some(());
            }
        }
        // Fallback: plain text run
        self.parse_plain_run()?;
        Some(())
    }

    fn parse_escaped(&mut self) -> Option<()> {
        self.expect_str("\\")?;
        let after = self.pos;
        let c = self.peek_char()?;
        if matches!(c, '*' | '_' | '~' | '\x60' | '#' | '.') {
            self.advance(1);
            self.emit_text(after, self.pos);
            Some(())
        } else {
            None
        }
    }

    fn parse_blocked_by_javascript(&mut self) -> Option<()> {
        None
    }

    fn has_scheme_prefix(s: &str) -> bool {
        let bytes = s.as_bytes();
        if bytes.is_empty() || !bytes[0].is_ascii_alphabetic() { return false; }
        let mut i = 1;
        while i < bytes.len() {
            let b = bytes[i];
            if b == b':' { return true; }
            if b.is_ascii_alphanumeric() || b == b'+' || b == b'-' || b == b'.' { i += 1; }
            else { return false; }
        }
        false
    }

    // Domain / URL helpers (simplified)
    fn parse_domain_name(&mut self) -> Option<&'a str> {
        if self.remaining().starts_with("localhost") {
            let s = self.pos;
            self.advance(9);
            return Some(&self.input[s..self.pos]);
        }
        let start = self.pos;
        let us = self.domain_underscore;
        let uni = self.domain_unicode;
        let first = |c: char| c.is_ascii_alphanumeric() || c == '-' || (uni && c > '\u{7f}' && c != '\u{a0}');
        let label = |c: char| first(c) || (us && c == '_');
        self.consume_while1(first)?;
        self.consume_while(label);
        // PEG requires at least one dot segment: ("." DomainChar DomainNameLabel*)+
        self.expect_str(".")?;
        self.consume_while1(first)?;
        self.consume_while(label);
        while self.try_parse(|p| {
            p.expect_str(".")?;
            p.consume_while1(first)?;
            p.consume_while(label);
            Some(())
        }).is_some() {}
        Some(&self.input[start..self.pos])
    }

    fn parse_url_scheme(&mut self) -> Option<&'a str> {
        let start = self.pos;
        self.consume_while1(|c| c.is_ascii_alphanumeric() || c == '+' || c == '-')?;
        self.expect_str(":")?;
        Some(&self.input[start..self.pos])
    }

    fn parse_url(&mut self) -> Option<String> {
        let start = self.pos;
        // PEG: URL = head:($(URLScheme URLAuthority) / $(URLAuthorityHost)) tail:$(URLBody*)
        if self.try_parse(|p| {
            p.parse_url_scheme()?;
            p.parse_url_authority()?;
            Some(())
        }).is_none() {
            self.parse_url_authority_host()?;
        }
        while self.try_parse(|p| { p.parse_url_body()?; Some(()) }).is_some() {}
        Some(self.input[start..self.pos].to_string())
    }

    fn parse_auto_link_url(&mut self) -> Option<String> {
        let start = self.pos;
        // PEG: AutoLinkURL = head:($(URLScheme URLAuthority) / $(URLAuthorityHost)) tail:$(AutoLinkURLBody*)
        if self.try_parse(|p| {
            p.parse_url_scheme()?;
            p.parse_url_authority()?;
            Some(())
        }).is_none() {
            self.domain_underscore = true;
            self.domain_unicode = true;
            let host = self.parse_url_authority_host();
            self.domain_underscore = false;
            self.domain_unicode = false;
            host?;
        }
        while self.try_parse(|p| { p.parse_auto_link_url_body()?; Some(()) }).is_some() {}
        Some(self.input[start..self.pos].to_string())
    }

    // PEG: LocalPart = LocalPartChar+ ("." LocalPartChar+)*, LocalPartChar = AlphaNumericOrMarkChar+ LocalPartSpecialChars*
    fn parse_local_part(&mut self) -> Option<&'a str> {
        let start = self.pos;
        let alnum = |c: char| c.is_ascii_alphanumeric() || (c > '\u{7f}' && c != '\u{a0}');
        let part = |c: char| alnum(c) || "!#$%&'*+/=?^_\x60{|}~-".contains(c);
        self.consume_while1(alnum)?;
        self.consume_while(part);
        while self.try_parse(|p| {
            p.expect_str(".")?;
            p.consume_while1(alnum)?;
            p.consume_while(part);
            Some(())
        }).is_some() {}
        Some(&self.input[start..self.pos])
    }

    fn parse_email(&mut self) -> Option<String> {
        self.try_parse(|p| { p.expect_str("mailto:")?; Some(()) });
        let start = self.pos;
        self.parse_local_part()?;
        self.expect_str("@")?;
        self.domain_unicode = true;
        let domain = self.parse_domain_name();
        self.domain_unicode = false;
        domain?;
        Some(self.input[start..self.pos].to_string())
    }

    fn parse_phone(&mut self) -> Option<(String, String)> {
        let phone_start = self.pos;
        self.expect_str("+")?;

        // PhoneNumber = PhonePrefix "-" Digits
        //             / PhonePrefix Digits "-" Digits
        //             / PhonePrefix Digits
        //             / Digits
        // PhonePrefix = Digits / "(" Digits ")"

        if let Some(number) = self.try_parse(|p| {
            // PhonePrefix: "(" Digits ")"
            p.expect_str("(")?;
            let prefix_digits = p.parse_digits()?.to_string();
            p.expect_str(")")?;

            // PhonePrefix "-" Digits
            if let Some(n) = p.try_parse(|p2| {
                p2.expect_str("-")?;
                let d = p2.parse_digits()?;
                Some(format!("{}{}", &prefix_digits, d))
            }) {
                return Some(n);
            }

            // PhonePrefix Digits "-" Digits
            if let Some(n) = p.try_parse(|p2| {
                let d1 = p2.parse_digits()?;
                p2.expect_str("-")?;
                let d2 = p2.parse_digits()?;
                Some(format!("{}{}{}", &prefix_digits, d1, d2))
            }) {
                return Some(n);
            }

            // PhonePrefix Digits
            if let Some(n) = p.try_parse(|p2| {
                let d = p2.parse_digits()?;
                Some(format!("{}{}", &prefix_digits, d))
            }) {
                return Some(n);
            }

            None
        }) {
            let text = self.input[phone_start..self.pos].to_string();
            return Some((text, number));
        }

        // PhonePrefix as plain Digits
        if let Some(number) = self.try_parse(|p| {
            let prefix_digits = p.parse_digits()?.to_string();

            // Digits "-" Digits
            if let Some(n) = p.try_parse(|p2| {
                p2.expect_str("-")?;
                let d = p2.parse_digits()?;
                Some(format!("{}{}", &prefix_digits, d))
            }) {
                return Some(n);
            }

            // Digits alone
            Some(prefix_digits)
        }) {
            let text = self.input[phone_start..self.pos].to_string();
            return Some((text, number));
        }

        None
    }

    fn cp_at(&self, pos: usize) -> Option<u32> {
        self.input.get(pos..)?.chars().next().map(|c| c as u32)
    }

    fn cp_len(cp: u32) -> usize {
        char::from_u32(cp).map_or(1, |c| c.len_utf8())
    }

    fn is_zwj_base(cp: u32) -> bool {
        (0x1F900..=0x1FAFF).contains(&cp)
            || (0x1F300..=0x1F5FF).contains(&cp)
            || (0x1F600..=0x1F64F).contains(&cp)
            || (0x1F680..=0x1F6FF).contains(&cp)
            || (0x2700..=0x27BF).contains(&cp)
            || (0x2600..=0x26FF).contains(&cp)
            || (0x2194..=0x2195).contains(&cp)
            || (0x2B1B..=0x2B1C).contains(&cp)
    }

    fn is_enclosed_badge(cp: u32) -> bool {
        cp == 0x1F0CF
            || cp == 0x1F18E
            || (0x1F191..=0x1F19A).contains(&cp)
            || cp == 0x1F201
            || (0x1F232..=0x1F23A).contains(&cp)
            || (0x1F250..=0x1F251).contains(&cp)
    }

    fn is_standalone_emoji(cp: u32) -> bool {
        Self::is_zwj_base(cp)
            || (0x2300..=0x23FF).contains(&cp)
            || (0x1F7E0..=0x1F7EB).contains(&cp)
            || cp == 0x1F7F0
            || Self::is_enclosed_badge(cp)
    }

    // These are emoji only when followed by VS16.
    fn is_text_presentation_emoji(cp: u32) -> bool {
        matches!(cp, 0x00A9 | 0x00AE | 0x203C | 0x2049 | 0x2122 | 0x2139)
            || (0x2196..=0x2199).contains(&cp)
            || (0x21A9..=0x21AA).contains(&cp)
            || cp == 0x24C2
            || (0x25AA..=0x25AB).contains(&cp)
            || cp == 0x25B6
            || cp == 0x25C0
            || (0x25FB..=0x25FE).contains(&cp)
            || (0x2934..=0x2935).contains(&cp)
            || (0x2B05..=0x2B07).contains(&cp)
            || cp == 0x2B50
            || cp == 0x2B55
            || cp == 0x3030
            || cp == 0x303D
            || cp == 0x3297
            || cp == 0x3299
            || cp == 0x1F004
            || (0x1F170..=0x1F171).contains(&cp)
            || (0x1F17E..=0x1F17F).contains(&cp)
            || cp == 0x1F202
            || cp == 0x1F21A
            || cp == 0x1F22F
    }

    fn is_regional_indicator(cp: u32) -> bool {
        (0x1F1E6..=0x1F1FF).contains(&cp)
    }

    fn is_vs(cp: u32) -> bool {
        cp == 0xFE0E || cp == 0xFE0F
    }

    // Returns the end offset of the tag sequence starting at `pos`.
    fn tag_sequence_end(&self, pos: usize) -> Option<usize> {
        if self.cp_at(pos)? != 0x1F3F4 {
            return None;
        }
        let mut p = pos + 4;
        let mut tags = 0;
        while let Some(cp) = self.cp_at(p) {
            if !(0xE0020..=0xE007E).contains(&cp) { break; }
            p += 4;
            tags += 1;
        }
        if tags == 0 || self.cp_at(p)? != 0xE007F {
            return None;
        }
        Some(p + 4)
    }

    fn keycap_end(&self, pos: usize) -> Option<usize> {
        let c = self.cp_at(pos)?;
        if !matches!(char::from_u32(c)?, '0'..='9' | '#' | '*') {
            return None;
        }
        let mut p = pos + 1;
        if self.cp_at(p) == Some(0xFE0F) { p += 3; }
        if self.cp_at(p)? != 0x20E3 { return None; }
        Some(p + 3)
    }

    // ZwjComponent = base + optional VS16 + optional Fitzpatrick modifier.
    fn zwj_component_end(&self, pos: usize) -> Option<usize> {
        let cp = self.cp_at(pos)?;
        if !Self::is_zwj_base(cp) { return None; }
        let mut p = pos + Self::cp_len(cp);
        if self.cp_at(p) == Some(0xFE0F) { p += 3; }
        if let Some(m) = self.cp_at(p) {
            if (0x1F3FB..=0x1F3FF).contains(&m) { p += 4; }
        }
        Some(p)
    }

    fn zwj_sequence_end(&self, pos: usize) -> Option<usize> {
        let mut p = self.zwj_component_end(pos)?;
        while self.cp_at(p) == Some(0x200D) {
            match self.zwj_component_end(p + 3) {
                Some(e) => p = e,
                None => break,
            }
        }
        Some(p)
    }

    fn optional_vs_end(&self, pos: usize) -> usize {
        match self.cp_at(pos) {
            Some(cp) if Self::is_vs(cp) => pos + 3,
            _ => pos,
        }
    }

    fn unicode_emoji_end(&self, pos: usize) -> Option<usize> {
        if let Some(e) = self.tag_sequence_end(pos) { return Some(e); }
        if let Some(e) = self.keycap_end(pos) { return Some(e); }
        if let Some(e) = self.zwj_sequence_end(pos) {
            return Some(self.optional_vs_end(e));
        }
        let cp = self.cp_at(pos)?;
        if Self::is_standalone_emoji(cp) {
            return Some(self.optional_vs_end(pos + Self::cp_len(cp)));
        }
        if Self::is_text_presentation_emoji(cp) {
            let p = pos + Self::cp_len(cp);
            return (self.cp_at(p) == Some(0xFE0F)).then_some(p + 3);
        }
        if Self::is_regional_indicator(cp) {
            let second = self.cp_at(pos + 4)?;
            return Self::is_regional_indicator(second).then_some(pos + 8);
        }
        None
    }

    fn parse_unicode_emoji(&mut self) -> Option<()> {
        let start = self.pos;
        let end = self.unicode_emoji_end(start)?;
        self.pos = end;
        self.events.push(GreenEvent::LeafUnicodeEmoji(start, end));
        Some(())
    }

    // AutolinkedURL: wraps in Link events, captures URL as DataStr
    fn parse_autolinked_url(&mut self) -> Option<()> {
        self.try_parse(|p| {
            p.start_node(SK::Link);
            if is_unicode_punctuation(p.peek_char()?) { return None; }
            p.lookahead(|p| {
                while p.try_parse(|p| {
                    let c = p.peek_char()?;
                    if !(c == ' ' || c == '\t' || c == '\r' || c == '\n' || c == ':' || c == '.' || c == '/' || c == '@') {
                        p.advance(c.len_utf8());
                    } else { return None; }
                    Some(())
                }).is_some() {}
                if p.try_parse(|p| { p.expect_str("://")?; Some(()) }).is_some() {
                } else if p.try_parse(|p| {
                    p.expect_str(".")?;
                    let c = p.peek_char()?;
                    if c.is_ascii_alphanumeric() { Some(()) } else { None }
                }).is_some() {
                } else { return None; }
                Some(())
            })?;
            let url_start = p.pos;
            p.parse_auto_link_url()?;
            let url_end = p.pos;
            let raw = &p.input[url_start..url_end];
            if !is_valid_autolink_tld(raw) {
                return None;
            }
            let href = if raw.starts_with("//") || raw.contains("://") || Self::has_scheme_prefix(raw) {
                raw.to_string()
            } else {
                format!("//{}", raw)
            };
            p.emit_text(url_start, url_end);
            p.events.push(GreenEvent::DataStr(href));
            p.finish_node(SK::Link);
            Some(())
        })?;
        Some(())
    }

    // UserMentionDirect: @user → emit MentionUser span excluding @ prefix
    fn parse_user_mention_direct(&mut self) -> Option<()> {
        self.expect_str("@")?;
        while self.try_parse(|p| { p.expect_str("@")?; Some(()) }).is_some() {}
        let name_start = self.pos;
        self.parse_utf8names_validation()?;
        self.try_parse(|p| {
            let c = p.peek_char()?;
            if c == ':' || c == '@' { p.advance(c.len_utf8()); } else { return None; }
            p.parse_utf8names_validation()?;
            Some(())
        });
        let user = &self.input[name_start..self.pos];
        if user.ends_with("__") { return None; }
        self.emit_leaf(SK::MentionUser, name_start, self.pos);
        Some(())
    }

    // ChannelMention: #channel → emit MentionChannel span excluding # prefix
    fn parse_channel_mention(&mut self) -> Option<()> {
        // text#char form (plain text, not a real mention)
        if self.try_parse(|p| {
            p.parse_text()?;
            let hash_start = p.pos;
            p.expect_str("#")?;
            p.parse_alpha_numeric_char()?;
            p.emit_text(hash_start, p.pos);
            Some(())
        }).is_some() {
            return Some(());
        }
        // Direct #channel form
        self.expect_str("#")?;
        let name_start = self.pos;
        self.parse_utf8names_validation()?;
        self.emit_leaf(SK::MentionChannel, name_start, self.pos);
        Some(())
    }

    // Manual References: wraps in Start(Link)/Finish(Link) with DataStr for href
    fn parse_references(&mut self) -> Option<()> {
        // Markdown link: [title](url)
        if self.try_parse(|p| {
            p.start_node(SK::Link);
            p.expect_str("[")?;
            while p.try_parse(|p| { p.parse_link_title()?; Some(()) }).is_some() {}
            p.expect_str("](")?;
            let ev_before = p.events.len();
            let href_start = p.pos;
            p.parse_markdown_link_ref()?;
            let href = p.input[href_start..p.pos].to_string();
            p.expect_str(")")?;
            let has_data_str = (ev_before..p.events.len()).any(|i| matches!(p.events[i], GreenEvent::DataStr(_)));
            if !has_data_str {
                p.events.push(GreenEvent::DataStr(href));
            }
            p.finish_node(SK::Link);
            Some(())
        }).is_some() {
            return Some(());
        }
        // Slack-style link: <url|title>
        if self.try_parse(|p| {
            p.start_node(SK::Link);
            p.expect_str("<")?;
            let ev_before = p.events.len();
            let href_start = p.pos;
            p.parse_link_ref()?;
            let href = p.input[href_start..p.pos].to_string();
            p.expect_str("|")?;
            p.parse_link_title2()?;
            p.expect_str(">")?;
            let has_data_str = (ev_before..p.events.len()).any(|i| matches!(p.events[i], GreenEvent::DataStr(_)));
            if !has_data_str {
                p.events.push(GreenEvent::DataStr(href));
            }
            p.finish_node(SK::Link);
            Some(())
        }).is_some() {
            return Some(());
        }
        None
    }

    fn is_emoji_boundary_before(&self) -> bool {
        if self.pos == 0 {
            return true;
        }
        let prev = self.input.as_bytes()[self.pos - 1];
        if prev < 0x80 {
            matches!(
                prev,
                b'*' | b'_' | b'~' | b'`' | b':' | b'\n' | b'<' | b'[' | b']'
                    | b'!' | b' ' | b'\t' | b'(' | b')' | b'|'
            )
        } else {
            self.pos >= 2
                && self.input.as_bytes()[self.pos - 2] == 0xC2
                && prev == 0xA0
        }
    }

    fn is_emoji_boundary_after(&self) -> bool {
        let bytes = self.input.as_bytes();
        if self.pos >= bytes.len() {
            return true;
        }
        let next = bytes[self.pos];
        if next < 0x80 {
            matches!(
                next,
                b'*' | b'_' | b'~' | b'`' | b':' | b'\n' | b'<' | b'[' | b']'
                    | b'!' | b' ' | b'\t' | b'(' | b')' | b'|'
            )
        } else {
            self.pos + 1 < bytes.len()
                && next == 0xC2
                && bytes[self.pos + 1] == 0xA0
        }
    }

    fn parse_emoji_short_code(&mut self) -> Option<()> {
        if !self.is_emoji_boundary_before() {
            return None;
        }
        self.expect_str(":")?;
        let name = self.parse_emoji_short_code_name()?;
        self.expect_str(":")?;
        if !self.is_emoji_boundary_after() {
            return None;
        }
        self.events.push(GreenEvent::LeafEmoji(name.to_string(), name.to_string()));
        Some(())
    }

    fn parse_emoji_short_code_name(&mut self) -> Option<&'a str> {
        self.consume_while1(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '+' || c == '.')
    }

    fn parse_emoticon_pattern(&mut self) -> Option<()> {
        static EMOTICONS: &[(&str, &str)] = &[
            (":-D", "smiley"), (":D", "smiley"), ("=D", "smiley"),
            (":')", "joy"), ("':-)", "joy"),
            (":-)", "slight_smile"), (":)", "slight_smile"), (":]", "slight_smile"),
            ("=]", "slight_smile"), ("=)", "slight_smile"),
            (":-*", "kissing_heart"), (":*", "kissing_heart"), (":^*", "kissing_heart"),
            (":-P", "stuck_out_tongue"), (":P", "stuck_out_tongue"),
            ("=P", "stuck_out_tongue"),
            (":-(", "disappointed"), (":(", "disappointed"),
            (":-[", "disappointed"), (":[", "disappointed"),
            ("=(", "disappointed"),
            (":-/", "confused"), (":/", "confused"), (":\\", "confused"),
            ("=/", "confused"), ("=\\", "confused"),
            (":'(", "cry"), (";(", "cry"), (";-(", "cry"),
            (":@", "angry"), (">:(", "angry"), (">:-(", "angry"),
            (":$", "flushed"), ("=$", "flushed"),
            (":-X", "no_mouth"), (":X", "no_mouth"), (":-#", "no_mouth"), (":#", "no_mouth"),
            ("=X", "no_mouth"), ("=#", "no_mouth"),
            (":-O", "open_mouth"), (":O", "open_mouth"), ("O_O", "open_mouth"),
            (";)", "wink"), (";-)", "wink"), (";D", "wink"), (";^)", "wink"),
            ("*-)", "wink"), ("*)", "wink"),
            ("B-)", "sunglasses"), ("B)", "sunglasses"), ("8)", "sunglasses"), ("8-)", "sunglasses"),
            ("D:", "fearful"),
            ("</3", "broken_heart"), ("<3", "heart"),
            (">:)", "laughing"), (">;)", "laughing"),
            (">.<", "persevere"),
            ("(y)", "thumbsup"),
            ("-_-", "expressionless"), ("-__-", "expressionless"), ("-___-", "expressionless"),
            ("X-P", "stuck_out_tongue_winking_eye"), (">:P", "stuck_out_tongue_winking_eye"),
            ("X)", "dizzy_face"), ("X-)", "dizzy_face"),
            ("#-)", "dizzy_face"), ("#)", "dizzy_face"),
            ("%-)", "dizzy_face"), ("%)", "dizzy_face"),
        ];
        let first = self.peek_byte()?;
        for &(pattern, shortcode) in EMOTICONS {
            if pattern.as_bytes()[0] != first { continue; }
            if self.remaining().starts_with(pattern) {
                let start = self.pos;
                self.advance(pattern.len());
                let end = self.pos;
                self.events.push(GreenEvent::LeafEmojiStatic(start, end, shortcode));
                return Some(());
            }
        }
        None
    }

    fn parse_emoticon(&mut self) -> Option<()> {
        if !self.config.emoticons { return None; }
        self.parse_emoticon_pattern()
    }


    // ── Generated rule methods ─────────────────────────────────────

    /// PEG rule: Start -> Node
    fn parse_start(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            p.parse_big_emoji()?;
            p.negative_lookahead(|p| {
                p.any_char()?;
                Some(())
            })?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            if p.try_parse(|p| {
                p.parse_blocks()?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.parse_paragraph()?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.parse_end_of_line()?;
                                // JS: return paragraph([plain('')]);


                Some(())
            }).is_some() {
            } else {
                return None;
            }
            while p.try_parse(|p| {
                if p.try_parse(|p| {
                    p.parse_blocks()?;

                    Some(())
                }).is_some() {
                } else if p.try_parse(|p| {
                    p.parse_paragraph()?;

                    Some(())
                }).is_some() {
                } else if p.try_parse(|p| {
                    p.parse_end_of_line()?;
                                        // JS: return paragraph([plain('')]);


                    Some(())
                }).is_some() {
                } else {
                    return None;
                }
                Some(())
            }).is_some() {}

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: Blocks -> Inline
    fn parse_blocks(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            p.parse_blockquote()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_block_spoiler()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_long_code()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_code()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_horizontal_rule()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_table()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_heading()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_tasks()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_ordered_list()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_unordered_list()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_katex()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_line_break()?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: Blockquote -> Node
    fn parse_blockquote(&mut self) -> Option<()> {
        self.parse_blockquote_line()?;
        while self.try_parse(|p| {
            p.parse_blockquote_line()?;
            Some(())
        }).is_some() {}
                // JS: return quote(b);


        Some(())
    }

    /// PEG rule: BlockquoteLine -> Node
    fn parse_blockquote_line(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            p.expect_str(">")?;
            while p.try_parse(|p| {
                let c0 = p.peek_char()?;
                if (c0 == ' ' || c0 == '\t') { p.advance(c0.len_utf8()); } else { return None; }
                Some(())
            }).is_some() {}
            p.parse_end_of_line()?;
                        // JS: return paragraph([plain('')]);


            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.expect_str(">")?;
            while p.try_parse(|p| {
                let c1 = p.peek_char()?;
                if (c1 == ' ' || c1 == '\t') { p.advance(c1.len_utf8()); } else { return None; }
                Some(())
            }).is_some() {}
            p.parse_paragraph()?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: BlockSpoiler -> Node
    fn parse_block_spoiler(&mut self) -> Option<()> {
        self.expect_str("||")?;
        self.parse_end_of_line()?;
        self.lookahead(|p| {
            p.negative_lookahead(|p| {
                p.expect_str("||")?;
                Some(())
            })?;
            Some(())
        })?;
        self.parse_paragraph()?;
        while self.try_parse(|p| {
            p.lookahead(|p| {
                p.negative_lookahead(|p| {
                    p.expect_str("||")?;
                    Some(())
                })?;
                Some(())
            })?;
            p.parse_paragraph()?;
            Some(())
        }).is_some() {}
        self.try_parse(|p| {
            p.parse_end_of_line()?;
            Some(())
        });
        self.expect_str("||")?;
                // JS: return spoilerBlock([first, ...rest]);


        Some(())
    }

    /// PEG rule: Table -> Node
    fn parse_table(&mut self) -> Option<()> {
        self.parse_table_row_line()?;
        self.parse_table_delimiter_row()?;
        while self.try_parse(|p| {
            p.parse_table_row_line()?;
            Some(())
        }).is_some() {}
                // JS: return table(header, aligns, body, [range().start, range().end]);


        Some(())
    }

    /// PEG rule: TableRowLine -> Vec<Vec<Inline>>
    fn parse_table_row_line(&mut self) -> Option<()> {
        self.expect_str("|")?;
        self.parse_table_cell()?;
        self.expect_str("|")?;
        while self.try_parse(|p| {
            p.parse_table_cell()?;
            p.expect_str("|")?;
            Some(())
        }).is_some() {}
        self.try_parse(|p| {
            p.parse_end_of_line()?;
            Some(())
        });

        Some(())
    }

    /// PEG rule: TableCell -> Vec<Inline>
    fn parse_table_cell(&mut self) -> Option<()> {
        while self.try_parse(|p| {
            p.parse_table_cell_item()?;
            Some(())
        }).is_some() {}

        Some(())
    }

    /// PEG rule: TableCellItem -> Inline
    fn parse_table_cell_item(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            let ev0 = p.pos;
            p.expect_str("\\|")?;
            p.emit_text(ev0, p.pos);

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.negative_lookahead(|p| {
                p.expect_str("|")?;
                Some(())
            })?;
            p.negative_lookahead(|p| {
                p.parse_end_of_line()?;
                Some(())
            })?;
            if p.try_parse(|p| {
                p.parse_inline_item_pattern()?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.parse_any()?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: TableDelimiterRow -> Inline
    fn parse_table_delimiter_row(&mut self) -> Option<()> {
        self.expect_str("|")?;
        self.parse_table_delimiter_cell()?;
        self.expect_str("|")?;
        while self.try_parse(|p| {
            p.parse_table_delimiter_cell()?;
            p.expect_str("|")?;
            Some(())
        }).is_some() {}
        self.try_parse(|p| {
            p.parse_end_of_line()?;
            Some(())
        });

        Some(())
    }

    /// PEG rule: TableDelimiterCell -> Inline
    fn parse_table_delimiter_cell(&mut self) -> Option<()> {
        while self.try_parse(|p| {
            let c0 = p.peek_char()?;
            if (c0 == ' ' || c0 == '\t') { p.advance(c0.len_utf8()); } else { return None; }
            Some(())
        }).is_some() {}
        self.try_parse(|p| {
            p.expect_str(":")?;
            Some(())
        });
        self.expect_str("-")?;
        while self.try_parse(|p| {
            p.expect_str("-")?;
            Some(())
        }).is_some() {}
        self.try_parse(|p| {
            p.expect_str(":")?;
            Some(())
        });
        while self.try_parse(|p| {
            let c1 = p.peek_char()?;
            if (c1 == ' ' || c1 == '\t') { p.advance(c1.len_utf8()); } else { return None; }
            Some(())
        }).is_some() {}
                // JS: if (left && right) { return 'center'; } ...


        Some(())
    }

    /// PEG rule: TimestampType -> Inline
    fn parse_timestamp_type(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            p.expect_str("t")?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.expect_str("T")?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.expect_str("d")?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.expect_str("D")?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.expect_str("f")?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.expect_str("F")?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.expect_str("R")?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: Unixtime = Digit|10|
    fn parse_unixtime(&mut self) -> Option<()> {
        let text0_start = self.pos;
        for _ in 0..10 {
            self.parse_digit()?;
        }
        let _text0 = &self.input[text0_start..self.pos];
        Some(())
    }

    /// PEG rule: TimestampHoursMinutesSeconds -> Inline
    fn parse_timestamp_hours_minutes_seconds(&mut self) -> Option<String> {
        let hours = self.parse_n_digits(2)?;
        self.expect_str(":")?;
        let minutes = self.parse_n_digits(2)?;
        self.expect_str(":")?;
        let seconds = self.parse_n_digits(2)?;
        let tz_offset = self.try_parse(|p| p.parse_timezone_offset());
        Some(Self::hours_to_epoch(&hours, &minutes, &seconds, tz_offset))
    }

    /// PEG rule: TimestampHoursMinutes -> Inline
    fn parse_timestamp_hours_minutes(&mut self) -> Option<String> {
        let hours = self.parse_n_digits(2)?;
        self.expect_str(":")?;
        let minutes = self.parse_n_digits(2)?;
        let tz_offset = self.try_parse(|p| p.parse_timezone_offset());
        Some(Self::hours_to_epoch(&hours, &minutes, "00", tz_offset))
    }

    /// PEG rule: Timestamp -> String (epoch seconds)
    fn parse_timestamp_time(&mut self) -> Option<String> {
        if let Some(s) = self.try_parse(|p| p.parse_timestamp_hours_minutes_seconds()) {
            return Some(s);
        }
        if let Some(s) = self.try_parse(|p| p.parse_timestamp_hours_minutes()) {
            return Some(s);
        }
        None
    }

    /// PEG rule: Timezone -> offset in seconds
    fn parse_timezone_offset(&mut self) -> Option<i64> {
        let sign: i64 = if self.try_parse(|p| { p.expect_str("+")?; Some(()) }).is_some() {
            1
        } else if self.try_parse(|p| { p.expect_str("-")?; Some(()) }).is_some() {
            -1
        } else {
            return None;
        };
        let tz_hour = self.parse_n_digits(2)?;
        self.expect_str(":")?;
        let tz_minute = self.parse_n_digits(2)?;
        let h: i64 = tz_hour.parse().ok()?;
        let m: i64 = tz_minute.parse().ok()?;
        Some(sign * (h * 3600 + m * 60))
    }

    fn days_from_civil(y: i64, m: u32, d: u32) -> i64 {
        let y = if m <= 2 { y - 1 } else { y };
        let m = if m <= 2 { m + 9 } else { m - 3 } as i64;
        let era = if y >= 0 { y } else { y - 399 } / 400;
        let yoe = (y - era * 400) as i64;
        let doy = (153 * m + 2) / 5 + d as i64 - 1;
        let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
        era * 146097 + doe - 719468
    }

    fn hours_to_epoch(hours: &str, minutes: &str, seconds: &str, tz_offset: Option<i64>) -> String {
        use std::time::{SystemTime, UNIX_EPOCH};
        let now_secs = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_secs() as i64;
        let today_days = now_secs / 86400;
        let h: i64 = hours.parse().unwrap_or(0);
        let mi: i64 = minutes.parse().unwrap_or(0);
        let s: i64 = seconds.parse().unwrap_or(0);
        let time_secs = h * 3600 + mi * 60 + s;
        let epoch = today_days * 86400 + time_secs - tz_offset.unwrap_or(0);
        epoch.to_string()
    }

    fn iso_to_epoch(year: &str, month: &str, day: &str, hours: &str, minutes: &str, seconds: &str, millis: &str, tz_offset: Option<i64>) -> String {
        let y: i64 = year.parse().unwrap_or(0);
        let mo: u32 = month.parse().unwrap_or(1);
        let d: u32 = day.parse().unwrap_or(1);
        let h: i64 = hours.parse().unwrap_or(0);
        let mi: i64 = minutes.parse().unwrap_or(0);
        let s: i64 = seconds.parse().unwrap_or(0);
        let ms: i64 = millis.parse().unwrap_or(0);
        let days = Self::days_from_civil(y, mo, d);
        let epoch = days * 86400 + h * 3600 + mi * 60 + s - tz_offset.unwrap_or(0);
        let _ = ms;
        epoch.to_string()
    }

    /// PEG rule: ISO8601Date -> Inline
    fn parse_iso8601date(&mut self) -> Option<String> {
        let year = self.parse_n_digits(4)?;
        self.expect_str("-")?;
        let month = self.parse_n_digits(2)?;
        self.expect_str("-")?;
        let day = self.parse_n_digits(2)?;
        self.expect_str("T")?;
        let hours = self.parse_n_digits(2)?;
        self.expect_str(":")?;
        let minutes = self.parse_n_digits(2)?;
        self.expect_str(":")?;
        let seconds = self.parse_n_digits(2)?;
        self.expect_str(".")?;
        let milliseconds = self.parse_n_digits(3)?;
        let tz_offset = self.try_parse(|p| p.parse_timezone_offset());
        Some(Self::iso_to_epoch(&year, &month, &day, &hours, &minutes, &seconds, &milliseconds, tz_offset))
    }

    /// PEG rule: ISO8601DateWithoutMilliseconds -> Inline
    fn parse_iso8601date_without_milliseconds(&mut self) -> Option<String> {
        let year = self.parse_n_digits(4)?;
        self.expect_str("-")?;
        let month = self.parse_n_digits(2)?;
        self.expect_str("-")?;
        let day = self.parse_n_digits(2)?;
        self.expect_str("T")?;
        let hours = self.parse_n_digits(2)?;
        self.expect_str(":")?;
        let minutes = self.parse_n_digits(2)?;
        self.expect_str(":")?;
        let seconds = self.parse_n_digits(2)?;
        let tz_offset = self.try_parse(|p| p.parse_timezone_offset());
        Some(Self::iso_to_epoch(&year, &month, &day, &hours, &minutes, &seconds, "000", tz_offset))
    }

    /// PEG rule: TimestampRules -> Inline
    fn parse_timestamp_rules(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            let outer_start = p.pos;
            p.expect_str("<t:")?;
            let date_start = p.pos;
            let date_str =
                if let Some(_) = p.try_parse(|p| { p.parse_unixtime()?; Some(()) }) {
                    p.input[date_start..p.pos].to_string()
                } else if let Some(s) = p.try_parse(|p| p.parse_iso8601date()) {
                    s
                } else if let Some(s) = p.try_parse(|p| p.parse_iso8601date_without_milliseconds()) {
                    s
                } else if let Some(s) = p.try_parse(|p| p.parse_timestamp_time()) {
                    s
                } else {
                    return None;
                };
            p.expect_str(":")?;
            let fmt_start = p.pos;
            p.parse_timestamp_type()?;
            let fmt_str = p.input[fmt_start..p.pos].to_string();
            p.expect_str(">")?;
            let outer_end = p.pos;
            p.start_node(SK::Timestamp);
            p.emit_data_str(date_str);
            p.emit_data_str(fmt_str);
            p.emit_text(outer_start, outer_end);
            p.finish_node(SK::Timestamp);
            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let outer_start = p.pos;
            p.expect_str("<t:")?;
            let date_start = p.pos;
            let date_str =
                if let Some(_) = p.try_parse(|p| { p.parse_unixtime()?; Some(()) }) {
                    p.input[date_start..p.pos].to_string()
                } else if let Some(s) = p.try_parse(|p| p.parse_iso8601date()) {
                    s
                } else if let Some(s) = p.try_parse(|p| p.parse_iso8601date_without_milliseconds()) {
                    s
                } else if let Some(s) = p.try_parse(|p| p.parse_timestamp_time()) {
                    s
                } else {
                    return None;
                };
            p.expect_str(">")?;
            let outer_end = p.pos;
            p.start_node(SK::Timestamp);
            p.emit_data_str(date_str);
            p.emit_data_str("t".to_string());
            p.emit_text(outer_start, outer_end);
            p.finish_node(SK::Timestamp);
            Some(())
        }).is_some() {
        } else {
            return None;
        }
        Some(())
    }

    /// PEG rule: Code -> Node
    fn parse_code(&mut self) -> Option<()> {
        self.try_parse(|p| {
            p.start_node(SK::Code);
            p.expect_str("```")?;
            p.try_parse(|p| {
                p.parse_code_language()?;
                Some(())
            });
            p.parse_end_of_line()?;
            p.parse_code_line()?;
            while p.try_parse(|p| {
                p.parse_code_line()?;
                Some(())
            }).is_some() {}
            p.parse_end_of_line()?;
            p.expect_str("```")?;
            p.finish_node(SK::Code);
            Some(())
        })?;

        Some(())
    }

    /// PEG rule: CodeLanguage -> Inline
    fn parse_code_language(&mut self) -> Option<()> {
        let text2_start = self.pos;
        let c1 = self.peek_char()?;
        if ((c1 >= 'a' && c1 <= 'z') || (c1 >= 'A' && c1 <= 'Z') || (c1 >= '0' && c1 <= '9') || c1 == ' ' || c1 == '_' || c1 == '-' || c1 == '.') { self.advance(c1.len_utf8()); } else { return None; }
        while self.try_parse(|p| {
            let c0 = p.peek_char()?;
            if ((c0 >= 'a' && c0 <= 'z') || (c0 >= 'A' && c0 <= 'Z') || (c0 >= '0' && c0 <= '9') || c0 == ' ' || c0 == '_' || c0 == '-' || c0 == '.') { p.advance(c0.len_utf8()); } else { return None; }
            Some(())
        }).is_some() {}
        let lang = &self.input[text2_start..self.pos];
        self.events.push(GreenEvent::DataStr(lang.to_string()));
        Some(())
    }

    /// PEG rule: LongCode -> Node
    fn parse_long_code(&mut self) -> Option<()> {
        self.try_parse(|p| {
            p.start_node(SK::Code);
            let text0_start = p.pos;
            p.expect_str("````")?;
            while p.try_parse(|p| {
                p.expect_str("`")?;
                Some(())
            }).is_some() {}
            let fence_len = p.pos - text0_start;
            let saved_fence = std::mem::replace(&mut p.code_fence, "`".repeat(fence_len));
            p.try_parse(|p| {
                p.parse_code_language()?;
                Some(())
            });
            p.parse_end_of_line()?;
            p.parse_long_code_line()?;
            while p.try_parse(|p| {
                p.parse_long_code_line()?;
                Some(())
            }).is_some() {}
            p.parse_long_code_close()?;
            p.code_fence = saved_fence;
            p.finish_node(SK::Code);
            Some(())
        })?;

        Some(())
    }

    /// PEG rule: LongCodeLine -> Inline
    fn parse_long_code_line(&mut self) -> Option<()> {
        self.negative_lookahead(|p| {
            p.parse_long_code_close()?;
            Some(())
        })?;
        let text1_start = self.pos;
        while self.try_parse(|p| {
            let c0 = p.peek_char()?;
            if !(c0 == '\r' || c0 == '\n') { p.advance(c0.len_utf8()); } else { return None; }
            Some(())
        }).is_some() {}
        self.emit_leaf(SK::CodeLine, text1_start, self.pos);
        self.parse_end_of_line()?;
        Some(())
    }

    /// PEG rule: LongCodeClose -> Inline
    fn parse_long_code_close(&mut self) -> Option<()> {
        let text0_start = self.pos;
        self.expect_str("`")?;
        while self.try_parse(|p| {
            p.expect_str("`")?;
            Some(())
        }).is_some() {}
        let fence = &self.input[text0_start..self.pos];
        if fence != self.code_fence { return None; }
        while self.try_parse(|p| {
            let c1 = p.peek_char()?;
            if (c1 == ' ' || c1 == '\t') { p.advance(c1.len_utf8()); } else { return None; }
            Some(())
        }).is_some() {}
        self.lookahead(|p| {
            if p.try_parse(|p| {
                p.parse_end_of_line()?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.negative_lookahead(|p| {
                    p.any_char()?;
                    Some(())
                })?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            Some(())
        })?;

        Some(())
    }

    /// PEG rule: CodeLine -> Inline
    fn parse_code_line(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            let start = p.pos;
            p.parse_code_chunk()?;
            p.events.push(GreenEvent::LeafStr(SK::CodeLine, start, p.pos));
            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.expect_str("\n")?;
            let start = p.pos;
            p.parse_code_chunk()?;
            p.events.push(GreenEvent::LeafStr(SK::CodeLine, start, p.pos));
            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.expect_str("\n")?;
            p.negative_lookahead(|p| {
                p.expect_str("```")?;
                Some(())
            })?;
            p.events.push(GreenEvent::LeafStr(SK::CodeLine, p.pos, p.pos));
            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: CodeChunkChar -> Inline
    fn parse_code_chunk_char(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            let c0 = p.peek_char()?;
            if !(c0 == '\r' || c0 == '\n' || c0 == '`') { p.advance(c0.len_utf8()); } else { return None; }

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.expect_str("`")?;
            let c1 = p.peek_char()?;
            if !(c1 == '`' || c1 == '\r' || c1 == '\n') { p.advance(c1.len_utf8()); } else { return None; }

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.expect_str("`")?;
            p.expect_str("`")?;
            let c2 = p.peek_char()?;
            if !(c2 == '`' || c2 == '\r' || c2 == '\n') { p.advance(c2.len_utf8()); } else { return None; }

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.expect_str("`")?;
            p.expect_str("`")?;
            p.lookahead(|p| {
                if p.try_parse(|p| {
                    p.expect_str("\r")?;

                    Some(())
                }).is_some() {
                } else if p.try_parse(|p| {
                    p.expect_str("\n")?;

                    Some(())
                }).is_some() {
                } else if p.try_parse(|p| {
                    p.negative_lookahead(|p| {
                        p.any_char()?;
                        Some(())
                    })?;

                    Some(())
                }).is_some() {
                } else {
                    return None;
                }
                Some(())
            })?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.expect_str("`")?;
            p.lookahead(|p| {
                if p.try_parse(|p| {
                    p.expect_str("\r")?;

                    Some(())
                }).is_some() {
                } else if p.try_parse(|p| {
                    p.expect_str("\n")?;

                    Some(())
                }).is_some() {
                } else if p.try_parse(|p| {
                    p.negative_lookahead(|p| {
                        p.any_char()?;
                        Some(())
                    })?;

                    Some(())
                }).is_some() {
                } else {
                    return None;
                }
                Some(())
            })?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: CodeChunk -> Inline
    fn parse_code_chunk(&mut self) -> Option<()> {
        let ev1 = self.pos;
        let text0_start = self.pos;
        self.parse_code_chunk_char()?;
        while self.try_parse(|p| {
            p.parse_code_chunk_char()?;
            Some(())
        }).is_some() {}
        let text0 = &self.input[text0_start..self.pos];
        let text = text0;
        self.emit_text(ev1, self.pos);

        Some(())
    }

    /// PEG rule: Heading -> Node
    fn parse_heading(&mut self) -> Option<()> {
        self.try_parse(|p| {
            p.start_node(SK::Heading);
            p.parse_heading_start()?;
            let c1 = p.peek_char()?;
            if (c1 == ' ' || c1 == '\t') { p.advance(c1.len_utf8()); } else { return None; }
            while p.try_parse(|p| {
                let c0 = p.peek_char()?;
                if (c0 == ' ' || c0 == '\t') { p.advance(c0.len_utf8()); } else { return None; }
                Some(())
            }).is_some() {}
            p.parse_heading_chunk()?;
            p.try_parse(|p| {
                p.parse_end_of_line()?;
                Some(())
            });
            p.finish_node(SK::Heading);
            Some(())
        })?;

        Some(())
    }

    /// PEG rule: HeadingStart -> usize
    fn parse_heading_start(&mut self) -> Option<()> {
        let mut count = 1usize;
        self.expect_str("#")?;
        for _ in 0..3 {
            if self.try_parse(|p| {
                p.expect_str("#")?;
                Some(())
            }).is_none() { break; }
            count += 1;
        }
        self.events.push(GreenEvent::DataU8(count as u8));
        Some(())
    }

    /// PEG rule: HeadingChunk -> Vec<Inline>
    fn parse_heading_chunk(&mut self) -> Option<()> {
        self.scan_line_hints();
        self.parse_heading_inline_item()?;
        while self.try_parse(|p| {
            p.parse_heading_inline_item()?;
            Some(())
        }).is_some() {}

        Some(())
    }

    /// PEG rule: HeadingInlineItem -> Inline
    fn parse_heading_inline_item(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            p.parse_inline_item_pattern()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.negative_lookahead(|p| {
                p.parse_end_of_line()?;
                Some(())
            })?;
            p.parse_any()?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: Tasks -> Node
    fn parse_tasks(&mut self) -> Option<()> {
        self.try_parse(|p| {
            p.start_node(SK::Tasks);
            p.parse_task()?;
            while p.try_parse(|p| {
                p.parse_task()?;
                Some(())
            }).is_some() {}
            p.finish_node(SK::Tasks);
            Some(())
        })?;

        Some(())
    }

    /// PEG rule: Task -> Inline
    fn parse_task(&mut self) -> Option<()> {
        self.expect_str("- [")?;
        self.parse_task_flag()?;
        self.expect_str("]")?;
        let c1 = self.peek_char()?;
        if (c1 == ' ' || c1 == '\t') { self.advance(c1.len_utf8()); } else { return None; }
        while self.try_parse(|p| {
            let c0 = p.peek_char()?;
            if (c0 == ' ' || c0 == '\t') { p.advance(c0.len_utf8()); } else { return None; }
            Some(())
        }).is_some() {}
        self.parse_inline()?;
        self.try_parse(|p| {
            p.parse_nested_lists()?;
            Some(())
        });
                // JS: return task(text, flag, nested);


        Some(())
    }

    /// PEG rule: TaskFlag -> bool
    fn parse_task_flag(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            p.expect_str("x")?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.expect_str(" ")?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: OrderedList -> Node
    fn parse_ordered_list(&mut self) -> Option<()> {
        self.try_parse(|p| {
            p.start_node(SK::OrderedList);
            p.parse_ordered_list_item()?;
            while p.try_parse(|p| {
                p.parse_ordered_list_item()?;
                Some(())
            }).is_some() {}
            p.finish_node(SK::OrderedList);
            Some(())
        })?;

        Some(())
    }

    /// PEG rule: OrderedListItem -> Inline
    fn parse_ordered_list_item(&mut self) -> Option<()> {
        let num_start = self.pos;
        self.parse_digits()?;
        let num_end = self.pos;
        self.expect_str(".")?;
        let c1 = self.peek_char()?;
        if (c1 == ' ' || c1 == '\t') { self.advance(c1.len_utf8()); } else { return None; }
        while self.try_parse(|p| {
            let c0 = p.peek_char()?;
            if (c0 == ' ' || c0 == '\t') { p.advance(c0.len_utf8()); } else { return None; }
            Some(())
        }).is_some() {}
        self.start_node(SK::ListItem);
        self.emit_data_str(self.input[num_start..num_end].to_string());
        self.parse_inline()?;
        self.try_parse(|p| {
            p.parse_nested_lists()?;
            Some(())
        });
        self.finish_node(SK::ListItem);

        Some(())
    }

    /// PEG rule: UnorderedList -> Node
    fn parse_unordered_list(&mut self) -> Option<()> {
        self.try_parse(|p| {
            p.start_node(SK::UnorderedList);
            if p.try_parse(|p| {
                p.parse_unordered_list_hyphen_item()?;
                while p.try_parse(|p| {
                    p.parse_unordered_list_hyphen_item()?;
                    Some(())
                }).is_some() {}

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.parse_unordered_list_asterisk_item()?;
                while p.try_parse(|p| {
                    p.parse_unordered_list_asterisk_item()?;
                    Some(())
                }).is_some() {}

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            p.finish_node(SK::UnorderedList);
            Some(())
        })?;

        Some(())
    }

    /// PEG rule: UnorderedListHyphenItem -> Inline
    fn parse_unordered_list_hyphen_item(&mut self) -> Option<()> {
        self.expect_str("-")?;
        let c1 = self.peek_char()?;
        if (c1 == ' ' || c1 == '\t') { self.advance(c1.len_utf8()); } else { return None; }
        while self.try_parse(|p| {
            let c0 = p.peek_char()?;
            if (c0 == ' ' || c0 == '\t') { p.advance(c0.len_utf8()); } else { return None; }
            Some(())
        }).is_some() {}
        self.start_node(SK::ListItem);
        self.parse_inline()?;
        self.try_parse(|p| {
            p.parse_nested_lists()?;
            Some(())
        });
        self.finish_node(SK::ListItem);

        Some(())
    }

    /// PEG rule: UnorderedListAsteriskItem -> Inline
    fn parse_unordered_list_asterisk_item(&mut self) -> Option<()> {
        self.expect_str("*")?;
        let c1 = self.peek_char()?;
        if (c1 == ' ' || c1 == '\t') { self.advance(c1.len_utf8()); } else { return None; }
        while self.try_parse(|p| {
            let c0 = p.peek_char()?;
            if (c0 == ' ' || c0 == '\t') { p.advance(c0.len_utf8()); } else { return None; }
            Some(())
        }).is_some() {}
        self.start_node(SK::ListItem);
        self.parse_unordered_list_item_content()?;
        self.try_parse(|p| {
            p.parse_nested_lists()?;
            Some(())
        });
        self.finish_node(SK::ListItem);

        Some(())
    }

    /// PEG rule: UnorderedListItemContent -> Vec<Inline>
    fn parse_unordered_list_item_content(&mut self) -> Option<()> {
        self.parse_unordered_list_item_content_item()?;
        while self.try_parse(|p| {
            p.parse_unordered_list_item_content_item()?;
            Some(())
        }).is_some() {}
        self.negative_lookahead(|p| {
            p.expect_str("*")?;
            Some(())
        })?;
        self.try_parse(|p| {
            p.parse_end_of_line()?;
            Some(())
        });

        Some(())
    }

    /// PEG rule: UnorderedListItemContentItem -> Inline
    fn parse_unordered_list_item_content_item(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            p.parse_inline_item_pattern()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.negative_lookahead(|p| {
                p.expect_str("*")?;
                Some(())
            })?;
            p.parse_any()?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: NestedLists -> Inline
    fn parse_nested_lists(&mut self) -> Option<()> {
        self.parse_nested_list_line()?;
        while self.try_parse(|p| {
            p.parse_nested_list_line()?;
            Some(())
        }).is_some() {}
                // JS: return nestedLists(lines);


        Some(())
    }

    /// PEG rule: NestedListLine -> Inline
    fn parse_nested_list_line(&mut self) -> Option<()> {
        self.start_node(SK::NestedListLine);
        let text2_start = self.pos;
        let c1 = self.peek_char()?;
        if (c1 == ' ' || c1 == '\t') { self.advance(c1.len_utf8()); } else { return None; }
        while self.try_parse(|p| {
            let c0 = p.peek_char()?;
            if (c0 == ' ' || c0 == '\t') { p.advance(c0.len_utf8()); } else { return None; }
            Some(())
        }).is_some() {}
        let text2 = &self.input[text2_start..self.pos];
        let indent_width = text2.chars().fold(0usize, |w, c| {
            if c == '\t' { w + (4 - (w % 4)) } else { w + 1 }
        });
        self.emit_data_str(indent_width.to_string());
        self.parse_nested_list_line_item()?;
        self.finish_node(SK::NestedListLine);
        Some(())
    }

    /// PEG rule: NestedListLineItem -> Inline
    fn parse_nested_list_line_item(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            p.emit_data_str("task".to_string());
            p.expect_str("- [")?;
            p.parse_task_flag()?;
            p.expect_str("]")?;
            let c1 = p.peek_char()?;
            if (c1 == ' ' || c1 == '\t') { p.advance(c1.len_utf8()); } else { return None; }
            while p.try_parse(|p| {
                let c0 = p.peek_char()?;
                if (c0 == ' ' || c0 == '\t') { p.advance(c0.len_utf8()); } else { return None; }
                Some(())
            }).is_some() {}
            p.parse_inline()?;
            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.emit_data_str("ordered".to_string());
            let num_start = p.pos;
            p.parse_digits()?;
            let num_end = p.pos;
            p.emit_data_str(p.input[num_start..num_end].to_string());
            p.expect_str(".")?;
            let c3 = p.peek_char()?;
            if (c3 == ' ' || c3 == '\t') { p.advance(c3.len_utf8()); } else { return None; }
            while p.try_parse(|p| {
                let c2 = p.peek_char()?;
                if (c2 == ' ' || c2 == '\t') { p.advance(c2.len_utf8()); } else { return None; }
                Some(())
            }).is_some() {}
            p.parse_inline()?;
            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.emit_data_str("-".to_string());
            p.expect_str("-")?;
            let c5 = p.peek_char()?;
            if (c5 == ' ' || c5 == '\t') { p.advance(c5.len_utf8()); } else { return None; }
            while p.try_parse(|p| {
                let c4 = p.peek_char()?;
                if (c4 == ' ' || c4 == '\t') { p.advance(c4.len_utf8()); } else { return None; }
                Some(())
            }).is_some() {}
            p.parse_inline()?;
            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.emit_data_str("*".to_string());
            p.expect_str("*")?;
            let c7 = p.peek_char()?;
            if (c7 == ' ' || c7 == '\t') { p.advance(c7.len_utf8()); } else { return None; }
            while p.try_parse(|p| {
                let c6 = p.peek_char()?;
                if (c6 == ' ' || c6 == '\t') { p.advance(c6.len_utf8()); } else { return None; }
                Some(())
            }).is_some() {}
            p.parse_unordered_list_item_content()?;
            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: Katex -> Node
    fn parse_katex(&mut self) -> Option<()> {
        let ev2 = self.pos;
        self.parse_katex_start()?;
        let text1_start = self.pos;
        while self.try_parse(|p| {
            if p.try_parse(|p| {
                let c0 = p.peek_char()?;
                if !(c0 == '$' || c0 == '\\') { p.advance(c0.len_utf8()); } else { return None; }

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.negative_lookahead(|p| {
                    p.parse_katex_end()?;
                    Some(())
                })?;
                p.any_char()?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            Some(())
        }).is_some() {}
        let text1 = &self.input[text1_start..self.pos];
        let content = text1;
        self.parse_katex_end()?;
        self.emit_leaf(SK::Katex, ev2, self.pos);

        Some(())
    }

    /// PEG rule: KatexStart -> Inline
    fn parse_katex_start(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            if !p.config.katex_parenthesis { return None; }
            p.expect_str("\\[")?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            if !p.config.katex_dollar { return None; }
            p.expect_str("$$")?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: KatexEnd -> Inline
    fn parse_katex_end(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            if !p.config.katex_parenthesis { return None; }
            p.expect_str("\\]")?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            if !p.config.katex_dollar { return None; }
            p.expect_str("$$")?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: KatexInline -> Inline
    fn parse_katex_inline(&mut self) -> Option<()> {
        let ev2 = self.pos;
        self.parse_katex_inline_start()?;
        let text1_start = self.pos;
        while self.try_parse(|p| {
            if p.try_parse(|p| {
                let c0 = p.peek_char()?;
                if !(c0 == '$' || c0 == '\\' || c0 == '\r' || c0 == '\n') { p.advance(c0.len_utf8()); } else { return None; }

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.negative_lookahead(|p| {
                    p.parse_katex_inline_end()?;
                    Some(())
                })?;
                p.any_char()?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            Some(())
        }).is_some() {}
        let text1 = &self.input[text1_start..self.pos];
        let content = text1;
        self.parse_katex_inline_end()?;
        self.emit_leaf(SK::InlineKatex, ev2, self.pos);

        Some(())
    }

    /// PEG rule: KatexInlineStart -> Inline
    fn parse_katex_inline_start(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            if !p.config.katex_parenthesis { return None; }
            p.expect_str("\\(")?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            if !p.config.katex_dollar { return None; }
            p.expect_str("$")?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: KatexInlineEnd -> Inline
    fn parse_katex_inline_end(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            if !p.config.katex_parenthesis { return None; }
            p.expect_str("\\)")?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            if !p.config.katex_dollar { return None; }
            p.expect_str("$")?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: LineBreak -> Node
    fn parse_line_break(&mut self) -> Option<()> {
        while self.try_parse(|p| {
            p.parse_space()?;
            Some(())
        }).is_some() {}
        self.parse_end_of_line()?;
        self.events.push(GreenEvent::LeafLineBreak);

        Some(())
    }

    /// PEG rule: HorizontalRule -> Node
    fn parse_horizontal_rule(&mut self) -> Option<()> {
        while self.try_parse(|p| {
            let c0 = p.peek_char()?;
            if (c0 == ' ' || c0 == '\t') { p.advance(c0.len_utf8()); } else { return None; }
            Some(())
        }).is_some() {}
        let marker_start = self.pos;
        self.parse_horizontal_rule_markers()?;
        let marker_end = self.pos;
        while self.try_parse(|p| {
            let c1 = p.peek_char()?;
            if (c1 == ' ' || c1 == '\t') { p.advance(c1.len_utf8()); } else { return None; }
            Some(())
        }).is_some() {}
        if self.try_parse(|p| {
            p.parse_end_of_line()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.negative_lookahead(|p| {
                p.any_char()?;
                Some(())
            })?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }
        self.events.push(GreenEvent::LeafHorizontalRule(marker_start, marker_end));

        Some(())
    }

    /// PEG rule: HorizontalRuleMarkers -> Inline
    fn parse_horizontal_rule_markers(&mut self) -> Option<()> {
        let mut _count = 0usize;
        for _ in 0..3 {
            self.expect_str("-")?;
            _count += 1;
        }
        loop {
            if self.try_parse(|p| {
            p.expect_str("-")?;
                Some(())
            }).is_none() { break; }
            _count += 1;
        }
        if _count < 3 { return None; }
                // JS: return [range().start, range().end];


        Some(())
    }

    /// PEG rule: Paragraph -> Node
    fn parse_paragraph(&mut self) -> Option<()> {
        self.try_parse(|p| {
            p.start_node(SK::Paragraph);
            p.parse_inline()?;
            p.finish_node(SK::Paragraph);
            Some(())
        })?;

        Some(())
    }

    /// PEG rule: InlineEmoji -> Inline
    fn parse_inline_emoji(&mut self) -> Option<()> {
        self.parse_emoji()?;

        Some(())
    }

    /// PEG rule: InlineEmoticon -> Inline
    fn parse_inline_emoticon(&mut self) -> Option<()> {
        self.parse_emoticon()?;
        self.lookahead(|p| {
            if p.try_parse(|p| {
                p.parse_emoticon_neighbor()?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.parse_inline_item_pattern()?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            Some(())
        })?;

        Some(())
    }

    /// PEG rule: PlainRunBeforeEmoticon -> Inline
    fn parse_plain_run_before_emoticon(&mut self) -> Option<()> {
        let ev0 = self.pos;
        self.expect_str("-")?;
        self.lookahead(|p| {
            p.expect_str("_")?;
            p.expect_str("-")?;
            p.any_char()?;
            Some(())
        })?;
        self.emit_text(ev0, self.pos);

        Some(())
    }

    /// PEG rule: EscapedTimestampRules -> Inline
    fn parse_escaped_timestamp_rules(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            let ev1 = p.pos;
            p.expect_str("\\")?;
            p.expect_str("<t:")?;
            let text0_start = p.pos;
            if p.try_parse(|p| { p.parse_unixtime()?; Some(()) }).is_some() {}
            else if p.try_parse(|p| { p.parse_iso8601date().map(|_| ()) }).is_some() {}
            else if p.try_parse(|p| { p.parse_iso8601date_without_milliseconds().map(|_| ()) }).is_some() {}
            else if p.try_parse(|p| { p.parse_timestamp_time().map(|_| ()) }).is_some() {}
            else { return None; }
            let _raw_date = &p.input[text0_start..p.pos];
            p.expect_str(":")?;
            p.parse_timestamp_type()?;
            p.expect_str(">")?;
            p.emit_text(ev1 + 1, p.pos);
            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let ev3 = p.pos;
            p.expect_str("\\")?;
            p.expect_str("<t:")?;
            let text2_start = p.pos;
            if p.try_parse(|p| { p.parse_unixtime()?; Some(()) }).is_some() {}
            else if p.try_parse(|p| { p.parse_iso8601date().map(|_| ()) }).is_some() {}
            else if p.try_parse(|p| { p.parse_iso8601date_without_milliseconds().map(|_| ()) }).is_some() {}
            else if p.try_parse(|p| { p.parse_timestamp_time().map(|_| ()) }).is_some() {}
            else { return None; }
            let _raw_date = &p.input[text2_start..p.pos];
            p.expect_str(">")?;
            p.emit_text(ev3 + 1, p.pos);
            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: InlineItemAlphaOrEmoticon -> Inline
    fn parse_inline_item_alpha_or_emoticon(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            p.parse_inline_emoticon()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_inline_item_alpha_path()?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: InlineItemAlphaOrColor -> Inline
    fn parse_inline_item_alpha_or_color(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            p.parse_color()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_inline_item_alpha_path()?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: InlineItemNonAlphaSlowPath -> Inline
    fn parse_inline_item_non_alpha_slow_path(&mut self) -> Option<()> {
        if self.line_has_at && self.try_parse(|p| p.parse_autolinked_email()).is_some() {
        } else if self.try_parse(|p| p.parse_inline_emoji()).is_some() {
        } else if (self.line_has_dot || self.line_has_colon_slash) && self.try_parse(|p| p.parse_autolinked_url()).is_some() {
        } else if self.line_has_hash && self.try_parse(|p| p.parse_channel_mention()).is_some() {
        } else {
            self.parse_plain_run()?;
        }

        Some(())
    }

    /// PEG rule: Spoiler -> Inline
    fn parse_spoiler(&mut self) -> Option<()> {
        self.try_parse(|p| {
            p.start_node(SK::Spoiler);
            p.expect_str("||")?;
            p.parse_spoiler_content_items()?;
            p.expect_str("||")?;
            p.finish_node(SK::Spoiler);
            Some(())
        })?;

        Some(())
    }

    /// PEG rule: SpoilerContentItems -> Vec<Inline>
    fn parse_spoiler_content_items(&mut self) -> Option<()> {
        self.parse_spoiler_content_item()?;
        while self.try_parse(|p| {
            p.parse_spoiler_content_item()?;
            Some(())
        }).is_some() {}

        Some(())
    }

    /// PEG rule: SpoilerContentItem -> Inline
    fn parse_spoiler_content_item(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            p.negative_lookahead(|p| {
                p.expect_str("||")?;
                Some(())
            })?;
            p.parse_inline_item_pattern()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.negative_lookahead(|p| {
                p.expect_str("||")?;
                Some(())
            })?;
            p.parse_any()?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: LinkTitle -> Inline
    fn parse_link_title(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            if p.try_parse(|p| {
                p.parse_whitespace()?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.parse_emphasis()?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let ev3 = p.pos;
            let text2_start = p.pos;
            let c1 = p.peek_char()?;
            if !(c1 == ']' || c1 == '(' || c1 == ')' || c1 == '*' || c1 == '_' || c1 == '~' || c1 == ' ' || c1 == '\t' || c1 == '\r' || c1 == '\n') { p.advance(c1.len_utf8()); } else { return None; }
            while p.try_parse(|p| {
                let c0 = p.peek_char()?;
                if !(c0 == ']' || c0 == '(' || c0 == ')' || c0 == '*' || c0 == '_' || c0 == '~' || c0 == ' ' || c0 == '\t' || c0 == '\r' || c0 == '\n') { p.advance(c0.len_utf8()); } else { return None; }
                Some(())
            }).is_some() {}
            let text2 = &p.input[text2_start..p.pos];
            let any_title = text2;
            p.emit_text(ev3, p.pos);

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let ev6 = p.pos;
            let text5_start = p.pos;
            p.negative_lookahead(|p| {
                p.expect_str("](")?;
                p.any_char()?;
                Some(())
            })?;
            p.negative_lookahead(|p| {
                p.expect_str("] [")?;
                while p.try_parse(|p| {
                    let c4 = p.peek_char()?;
                    if !(c4 == ']') { p.advance(c4.len_utf8()); } else { return None; }
                    Some(())
                }).is_some() {}
                p.expect_str("](")?;
                Some(())
            })?;
            p.any_char()?;
            let text5 = &p.input[text5_start..p.pos];
            let any_title = text5;
            p.emit_text(ev6, p.pos);

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: LinkTitle2 -> Inline
    fn parse_link_title2(&mut self) -> Option<()> {
        let text2_start = self.pos;
        if self.try_parse(|p| {
            let c1 = p.peek_char()?;
            if ((c1 >= ' ' && c1 <= ';') || c1 == '=' || (c1 >= '?' && c1 <= '`') || (c1 >= 'a' && c1 <= '{') || (c1 >= '}' && c1 <= '\u{ff}')) { p.advance(c1.len_utf8()); } else { return None; }

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_non_ascii()?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }
        while self.try_parse(|p| {
            if p.try_parse(|p| {
                let c0 = p.peek_char()?;
                if ((c0 >= ' ' && c0 <= ';') || c0 == '=' || (c0 >= '?' && c0 <= '`') || (c0 >= 'a' && c0 <= '{') || (c0 >= '}' && c0 <= '\u{ff}')) { p.advance(c0.len_utf8()); } else { return None; }

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.parse_non_ascii()?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            Some(())
        }).is_some() {}
        let text2 = &self.input[text2_start..self.pos];
        self.emit_text(text2_start, self.pos);

        Some(())
    }

    /// PEG rule: MarkdownLinkRef -> Inline
    fn parse_markdown_link_ref(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            p.parse_markdown_link_url()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_markdown_link_file_path()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let (_text, number) = p.parse_phone()?;
            p.events.push(GreenEvent::DataStr(format!("tel:{}", number)));
            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: LinkRef -> Inline
    fn parse_link_ref(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            p.parse_url()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_file_path()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let (_text, number) = p.parse_phone()?;
            p.events.push(GreenEvent::DataStr(format!("tel:{}", number)));
            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: FilePath -> Inline
    fn parse_file_path(&mut self) -> Option<()> {
        let text0_start = self.pos;
        self.parse_url_scheme()?;
        self.parse_url_body()?;
        while self.try_parse(|p| {
            p.parse_url_body()?;
            Some(())
        }).is_some() {}
        let text0 = &self.input[text0_start..self.pos];

        Some(())
    }

    /// PEG rule: MarkdownLinkFilePath -> Inline
    fn parse_markdown_link_file_path(&mut self) -> Option<()> {
        let text0_start = self.pos;
        self.parse_url_scheme()?;
        self.parse_markdown_link_url_body()?;
        while self.try_parse(|p| {
            p.parse_markdown_link_url_body()?;
            Some(())
        }).is_some() {}
        let text0 = &self.input[text0_start..self.pos];

        Some(())
    }

    /// PEG rule: MarkdownLinkURL -> Inline
    fn parse_markdown_link_url(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            let text0_start = p.pos;
            p.parse_url_scheme()?;
            p.parse_url_authority()?;
            let text0 = &p.input[text0_start..p.pos];

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let text1_start = p.pos;
            p.parse_url_authority_host()?;
            let text1 = &p.input[text1_start..p.pos];

            Some(())
        }).is_some() {
        } else {
            return None;
        }
        let text2_start = self.pos;
        while self.try_parse(|p| {
            p.parse_markdown_link_url_body()?;
            Some(())
        }).is_some() {}
        let text2 = &self.input[text2_start..self.pos];
        let tail = text2;
                // JS: return head + tail;


        Some(())
    }

    /// PEG rule: MarkdownLinkURLBody -> Inline
    fn parse_markdown_link_url_body(&mut self) -> Option<()> {
        self.negative_lookahead(|p| {
            if p.try_parse(|p| {
                p.parse_markdown_link_extra()?;
                while p.try_parse(|p| {
                    p.parse_markdown_link_extra()?;
                    Some(())
                }).is_some() {}
                if p.try_parse(|p| {
                    p.parse_whitespace()?;

                    Some(())
                }).is_some() {
                } else if p.try_parse(|p| {
                    p.parse_end_of_line()?;

                    Some(())
                }).is_some() {
                } else {
                    return None;
                }

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.parse_whitespace()?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            Some(())
        })?;
        self.negative_lookahead(|p| {
            p.expect_str(")")?;
            Some(())
        })?;
        if self.try_parse(|p| {
            p.parse_any_text()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let c1 = p.peek_char()?;
            if (c1 == '*' || c1 == '[' || c1 == '/' || c1 == ']' || c1 == '^' || c1 == '_' || c1 == '`' || c1 == '{' || c1 == '}' || c1 == '~') { p.advance(c1.len_utf8()); } else { return None; }

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.expect_str("(")?;
            while p.try_parse(|p| {
                p.parse_markdown_link_url_body_paren()?;
                Some(())
            }).is_some() {}
            p.expect_str(")")?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }
        while self.try_parse(|p| {
            p.negative_lookahead(|p| {
                if p.try_parse(|p| {
                    p.parse_markdown_link_extra()?;
                    while p.try_parse(|p| {
                        p.parse_markdown_link_extra()?;
                        Some(())
                    }).is_some() {}
                    if p.try_parse(|p| {
                        p.parse_whitespace()?;

                        Some(())
                    }).is_some() {
                    } else if p.try_parse(|p| {
                        p.parse_end_of_line()?;

                        Some(())
                    }).is_some() {
                    } else {
                        return None;
                    }

                    Some(())
                }).is_some() {
                } else if p.try_parse(|p| {
                    p.parse_whitespace()?;

                    Some(())
                }).is_some() {
                } else {
                    return None;
                }
                Some(())
            })?;
            p.negative_lookahead(|p| {
                p.expect_str(")")?;
                Some(())
            })?;
            if p.try_parse(|p| {
                p.parse_any_text()?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                let c0 = p.peek_char()?;
                if (c0 == '*' || c0 == '[' || c0 == '/' || c0 == ']' || c0 == '^' || c0 == '_' || c0 == '`' || c0 == '{' || c0 == '}' || c0 == '~') { p.advance(c0.len_utf8()); } else { return None; }

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str("(")?;
                while p.try_parse(|p| {
                    p.parse_markdown_link_url_body_paren()?;
                    Some(())
                }).is_some() {}
                p.expect_str(")")?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            Some(())
        }).is_some() {}

        Some(())
    }

    /// PEG rule: MarkdownLinkURLBodyParen -> Inline
    fn parse_markdown_link_url_body_paren(&mut self) -> Option<()> {
        self.negative_lookahead(|p| {
            if p.try_parse(|p| {
                p.parse_whitespace()?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.parse_end_of_line()?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str(")")?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            Some(())
        })?;
        if self.try_parse(|p| {
            p.parse_any_text()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let c0 = p.peek_char()?;
            if (c0 == '*' || c0 == '[' || c0 == '/' || c0 == ']' || c0 == '^' || c0 == '_' || c0 == '`' || c0 == '{' || c0 == '}' || c0 == '~' || c0 == '(') { p.advance(c0.len_utf8()); } else { return None; }

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: MarkdownLinkExtra -> Inline
    fn parse_markdown_link_extra(&mut self) -> Option<()> {
        let c0 = self.peek_char()?;
        if (c0 == '.' || c0 == ',' || c0 == '!' || c0 == '%' || c0 == '*' || c0 == '"' || c0 == '\'' || c0 == ':' || c0 == ';' || c0 == '=') { self.advance(c0.len_utf8()); } else { return None; }

        Some(())
    }

    /// PEG rule: Image -> Inline
    fn parse_image(&mut self) -> Option<()> {
        self.start_node(SK::Image);
        self.expect_str("![")?;
        let label_start = self.pos;
        let ev = self.events.len();
        self.try_parse(|p| {
            p.parse_line()?;
            Some(())
        });
        let label_end = self.pos;
        self.events.truncate(ev);
        self.emit_text(label_start, label_end);
        self.expect_str("](")?;
        let href_start = self.pos;
        self.parse_markdown_link_ref()?;
        let href = self.input[href_start..self.pos].to_string();
        self.expect_str(")")?;
        self.events.push(GreenEvent::DataStr(href));
        self.finish_node(SK::Image);
        Some(())
    }

    /// PEG rule: URLBody -> Inline
    fn parse_url_body(&mut self) -> Option<()> {
        self.negative_lookahead(|p| {
            if p.try_parse(|p| {
                p.parse_extra()?;
                while p.try_parse(|p| {
                    p.parse_extra()?;
                    Some(())
                }).is_some() {}
                if p.try_parse(|p| {
                    p.parse_whitespace()?;

                    Some(())
                }).is_some() {
                } else if p.try_parse(|p| {
                    p.parse_end_of_line()?;

                    Some(())
                }).is_some() {
                } else if p.try_parse(|p| {
                    p.negative_lookahead(|p| {
                        p.any_char()?;
                        Some(())
                    })?;

                    Some(())
                }).is_some() {
                } else {
                    return None;
                }

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.parse_whitespace()?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            Some(())
        })?;
        if self.try_parse(|p| {
            p.parse_any_text()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let c1 = p.peek_char()?;
            if (c1 == '*' || c1 == '[' || c1 == '/' || c1 == ']' || c1 == '^' || c1 == '_' || c1 == '`' || c1 == '{' || c1 == '}' || c1 == '~' || c1 == '(') { p.advance(c1.len_utf8()); } else { return None; }

            Some(())
        }).is_some() {
        } else {
            return None;
        }
        while self.try_parse(|p| {
            p.negative_lookahead(|p| {
                if p.try_parse(|p| {
                    p.parse_extra()?;
                    while p.try_parse(|p| {
                        p.parse_extra()?;
                        Some(())
                    }).is_some() {}
                    if p.try_parse(|p| {
                        p.parse_whitespace()?;

                        Some(())
                    }).is_some() {
                    } else if p.try_parse(|p| {
                        p.parse_end_of_line()?;

                        Some(())
                    }).is_some() {
                    } else if p.try_parse(|p| {
                        p.negative_lookahead(|p| {
                            p.any_char()?;
                            Some(())
                        })?;

                        Some(())
                    }).is_some() {
                    } else {
                        return None;
                    }

                    Some(())
                }).is_some() {
                } else if p.try_parse(|p| {
                    p.parse_whitespace()?;

                    Some(())
                }).is_some() {
                } else {
                    return None;
                }
                Some(())
            })?;
            if p.try_parse(|p| {
                p.parse_any_text()?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                let c0 = p.peek_char()?;
                if (c0 == '*' || c0 == '[' || c0 == '/' || c0 == ']' || c0 == '^' || c0 == '_' || c0 == '`' || c0 == '{' || c0 == '}' || c0 == '~' || c0 == '(') { p.advance(c0.len_utf8()); } else { return None; }

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            Some(())
        }).is_some() {}

        Some(())
    }

    /// PEG rule: URLAuthority -> Inline
    fn parse_url_authority(&mut self) -> Option<()> {
        let text0_start = self.pos;
        self.expect_str("//")?;
        self.try_parse(|p| {
            p.parse_url_authority_user_info()?;
            Some(())
        });
        self.domain_underscore = true;
        self.domain_unicode = true;
        let host = self.parse_url_authority_host();
        self.domain_underscore = false;
        self.domain_unicode = false;
        host?;
        let text0 = &self.input[text0_start..self.pos];

        Some(())
    }

    /// PEG rule: URLAuthorityUserInfo -> Inline
    fn parse_url_authority_user_info(&mut self) -> Option<()> {
        let text0_start = self.pos;
        self.parse_url_authority_user()?;
        self.try_parse(|p| {
            p.expect_str(":")?;
            p.parse_url_authority_password()?;
            Some(())
        });
        self.expect_str("@")?;
        let text0 = &self.input[text0_start..self.pos];

        Some(())
    }

    /// PEG rule: URLAuthorityUser -> Inline
    fn parse_url_authority_user(&mut self) -> Option<()> {
        let text2_start = self.pos;
        if self.try_parse(|p| {
            p.parse_alpha_digit()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.negative_lookahead(|p| {
                let c1 = p.peek_char()?;
                if (c1 == '@' || c1 == '/') { p.advance(c1.len_utf8()); } else { return None; }
                Some(())
            })?;
            p.parse_safe()?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }
        while self.try_parse(|p| {
            if p.try_parse(|p| {
                p.parse_alpha_digit()?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.negative_lookahead(|p| {
                    let c0 = p.peek_char()?;
                    if (c0 == '@' || c0 == '/') { p.advance(c0.len_utf8()); } else { return None; }
                    Some(())
                })?;
                p.parse_safe()?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            Some(())
        }).is_some() {}
        let text2 = &self.input[text2_start..self.pos];

        Some(())
    }

    /// PEG rule: URLAuthorityPassword -> Inline
    fn parse_url_authority_password(&mut self) -> Option<()> {
        let text2_start = self.pos;
        if self.try_parse(|p| {
            p.parse_alpha_digit()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.negative_lookahead(|p| {
                let c1 = p.peek_char()?;
                if (c1 == '@' || c1 == '/') { p.advance(c1.len_utf8()); } else { return None; }
                Some(())
            })?;
            p.parse_safe()?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }
        while self.try_parse(|p| {
            if p.try_parse(|p| {
                p.parse_alpha_digit()?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.negative_lookahead(|p| {
                    let c0 = p.peek_char()?;
                    if (c0 == '@' || c0 == '/') { p.advance(c0.len_utf8()); } else { return None; }
                    Some(())
                })?;
                p.parse_safe()?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            Some(())
        }).is_some() {}
        let text2 = &self.input[text2_start..self.pos];

        Some(())
    }

    /// PEG rule: URLAuthorityHost -> Inline
    fn parse_url_authority_host(&mut self) -> Option<()> {
        self.parse_url_authority_host_name()?;
        self.try_parse(|p| {
            p.expect_str(":")?;
            p.parse_url_authority_port()?;
            Some(())
        });

        Some(())
    }

    /// PEG rule: URLAuthorityHostName -> Inline
    fn parse_url_authority_host_name(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            p.parse_domain_name()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            // PEG: Digits |1..4, "."| "." Digits — IP-like 1.2.3.4
            p.parse_digits()?;
            let mut count = 1usize;
            while count < 4 {
                if p.try_parse(|p| {
                    p.expect_str(".")?;
                    p.parse_digits()?;
                    Some(())
                }).is_none() { break; }
                count += 1;
            }
            p.expect_str(".")?;
            p.parse_digits()?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: URLAuthorityPort -> Inline
    fn parse_url_authority_port(&mut self) -> Option<()> {
        self.parse_digits()?;

        Some(())
    }

    /// PEG rule: AutolinkedPhone -> Inline
    fn parse_autolinked_phone(&mut self) -> Option<()> {
        let start = self.pos;
        let (_text, number) = self.parse_phone()?;
        let end = self.pos;
        if number.len() < 5 {
            self.events.push(GreenEvent::LeafText(start, end));
            return Some(());
        }
        self.events.push(GreenEvent::Start(SK::Link));
        self.events.push(GreenEvent::LeafText(start, end));
        self.events.push(GreenEvent::DataStr(format!("tel:{}", number)));
        self.events.push(GreenEvent::Finish(SK::Link));
        Some(())
    }

    /// PEG rule: AutolinkedEmail -> Inline
    fn parse_autolinked_email(&mut self) -> Option<()> {
        self.try_parse(|p| {
            p.start_node(SK::Link);
            p.lookahead(|p| {
                while p.try_parse(|p| {
                    let c0 = p.peek_char()?;
                    if !(c0 == ' ' || c0 == '\t' || c0 == '\r' || c0 == '\n' || c0 == '@') { p.advance(c0.len_utf8()); } else { return None; }
                    Some(())
                }).is_some() {}
                p.expect_str("@")?;
                Some(())
            })?;
            if p.remaining().starts_with("mailto:") { p.advance(7); }
            let email_start = p.pos;
            p.parse_email()?;
            let email_end = p.pos;
            let email = &p.input[email_start..email_end];
            if !is_valid_autolink_tld(email) {
                return None;
            }
            p.emit_text(email_start, email_end);
            let mailto = format!("mailto:{}", email);
            p.events.push(GreenEvent::DataStr(mailto));
            p.finish_node(SK::Link);
            Some(())
        })?;

        Some(())
    }

    /// PEG rule: PlainUnderscoreThenDomain -> Inline
    fn parse_plain_underscore_then_domain(&mut self) -> Option<()> {
        let ev1 = self.pos;
        self.expect_str("_")?;
        self.parse_domain_name()?;
        self.lookahead(|p| {
            if p.try_parse(|p| {
                p.parse_end_of_line()?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.negative_lookahead(|p| {
                    p.any_char()?;
                    Some(())
                })?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                let c0 = p.peek_char()?;
                if !(c0 == '_') { p.advance(c0.len_utf8()); } else { return None; }

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            Some(())
        })?;
        self.emit_text(ev1, self.pos);

        Some(())
    }

    /// PEG rule: AutoLinkURLBody -> Inline
    fn parse_auto_link_url_body(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            let c0 = p.peek_char()?;
            if !(c0 == ' ' || c0 == '\t' || c0 == '\r' || c0 == '\n' || c0 == '.' || c0 == ',' || c0 == '!' || c0 == '%' || c0 == '~' || c0 == '*' || c0 == '"' || c0 == '\'' || c0 == ':' || c0 == ';' || c0 == '(' || c0 == ')' || c0 == '=' || c0 == '~') { p.advance(c0.len_utf8()); } else { return None; }

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.negative_lookahead(|p| {
                while p.try_parse(|p| {
                    p.parse_extra()?;
                    Some(())
                }).is_some() {}
                if p.try_parse(|p| {
                    p.parse_whitespace()?;

                    Some(())
                }).is_some() {
                } else if p.try_parse(|p| {
                    p.parse_end_of_line()?;

                    Some(())
                }).is_some() {
                } else if p.try_parse(|p| {
                    p.negative_lookahead(|p| {
                        p.any_char()?;
                        Some(())
                    })?;

                    Some(())
                }).is_some() {
                } else {
                    return None;
                }
                Some(())
            })?;
            p.any_char()?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: Emphasis -> Inline
    fn parse_emphasis(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            p.parse_maybe_bold()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_maybe_italic()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_maybe_strikethrough()?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: MaybeBold -> Inline
    fn parse_maybe_bold(&mut self) -> Option<()> {
        if self.skip_bold { return None; }
        self.skip_bold = true;
        if self.try_parse(|p| {
            p.parse_bold()?;
                        p.skip_bold = false;


            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.skip_bold = false; return None;
            p.parse_blocked_by_javascript()?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: MaybeStrikethrough -> Inline
    fn parse_maybe_strikethrough(&mut self) -> Option<()> {
        if self.skip_strikethrough { return None; }
        self.skip_strikethrough = true;
        if self.try_parse(|p| {
            p.parse_strikethrough()?;
                        p.skip_strikethrough = false;


            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.skip_strikethrough = false; return None;
            p.parse_blocked_by_javascript()?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: MaybeItalic -> Inline
    fn parse_maybe_italic(&mut self) -> Option<()> {
        if self.skip_italic { return None; }
        self.skip_italic = true;
        if self.try_parse(|p| {
            p.parse_italic()?;
                        p.skip_italic = false;


            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.skip_italic = false; return None;
            p.parse_blocked_by_javascript()?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: MaybeReferences -> Inline
    fn parse_maybe_references(&mut self) -> Option<()> {
        if self.skip_references { return None; }
        self.skip_references = true;
        if self.try_parse(|p| {
            p.parse_references()?;
                        p.skip_references = false;


            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.skip_references = false; return None;
            p.parse_blocked_by_javascript()?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: Italic -> Inline
    fn parse_italic(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            let ev5 = p.pos;
            let text4_start = p.pos;
            let c1 = p.peek_char()?;
            if ((c1 >= 'a' && c1 <= 'z') || (c1 >= 'A' && c1 <= 'Z') || (c1 >= '0' && c1 <= '9')) { p.advance(c1.len_utf8()); } else { return None; }
            while p.try_parse(|p| {
                let c0 = p.peek_char()?;
                if ((c0 >= 'a' && c0 <= 'z') || (c0 >= 'A' && c0 <= 'Z') || (c0 >= '0' && c0 <= '9')) { p.advance(c0.len_utf8()); } else { return None; }
                Some(())
            }).is_some() {}
            let c2 = p.peek_char()?;
            if (c2 == '_') { p.advance(c2.len_utf8()); } else { return None; }
            p.try_parse(|p| {
                let c3 = p.peek_char()?;
                if (c3 == '_') { p.advance(c3.len_utf8()); } else { return None; }
                Some(())
            });
            let text4 = &p.input[text4_start..p.pos];
            let value = text4;
            p.emit_text(ev5, p.pos);

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let open_start = p.pos;
            let c6 = p.peek_char()?;
            if c6 == '_' { p.advance(c6.len_utf8()); } else { return None; }
            let c7 = p.peek_char()?;
            if c7 == '_' { p.advance(c7.len_utf8()); } else { return None; }
            p.emit_text(open_start, p.pos);
            p.parse_italic_content_items()?;
            let close_start = p.pos;
            let c8 = p.peek_char()?;
            if c8 == '_' { p.advance(c8.len_utf8()); } else { return None; }
            let c9 = p.peek_char()?;
            if c9 == '_' { p.advance(c9.len_utf8()); } else { return None; }
            let c11 = p.peek_char()?;
            if c11.is_ascii_alphanumeric() { p.advance(c11.len_utf8()); } else { return None; }
            while p.try_parse(|p| {
                let c10 = p.peek_char()?;
                if c10.is_ascii_alphanumeric() { p.advance(c10.len_utf8()); } else { return None; }
                Some(())
            }).is_some() {}
            p.emit_text(close_start, p.pos);
            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let open_start = p.pos;
            let c13 = p.peek_char()?;
            if c13 == '_' { p.advance(c13.len_utf8()); } else { return None; }
            p.emit_text(open_start, p.pos);
            p.parse_italic_content_items()?;
            let close_start = p.pos;
            let c14 = p.peek_char()?;
            if c14 == '_' { p.advance(c14.len_utf8()); } else { return None; }
            let c16 = p.peek_char()?;
            if c16.is_ascii_alphabetic() { p.advance(c16.len_utf8()); } else { return None; }
            while p.try_parse(|p| {
                let c15 = p.peek_char()?;
                if c15.is_ascii_alphabetic() { p.advance(c15.len_utf8()); } else { return None; }
                Some(())
            }).is_some() {}
            p.emit_text(close_start, p.pos);
            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let c18 = p.peek_char()?;
            if (c18 == '_') { p.advance(c18.len_utf8()); } else { return None; }
            let c19 = p.peek_char()?;
            if (c19 == '_') { p.advance(c19.len_utf8()); } else { return None; }
            p.parse_italic_content()?;
            let c20 = p.peek_char()?;
            if (c20 == '_') { p.advance(c20.len_utf8()); } else { return None; }
            let c21 = p.peek_char()?;
            if (c21 == '_') { p.advance(c21.len_utf8()); } else { return None; }

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let c22 = p.peek_char()?;
            if (c22 == '_') { p.advance(c22.len_utf8()); } else { return None; }
            p.parse_italic_content()?;
            let c23 = p.peek_char()?;
            if (c23 == '_') { p.advance(c23.len_utf8()); } else { return None; }

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: ItalicContent -> Inline
    fn parse_italic_content(&mut self) -> Option<()> {
        self.try_parse(|p| {
            p.start_node(SK::Italic);
            p.parse_italic_content_items()?;
            p.finish_node(SK::Italic);
            Some(())
        })?;

        Some(())
    }

    /// PEG rule: ItalicContentItems -> Vec<Inline>
    fn parse_italic_content_items(&mut self) -> Option<()> {
        self.parse_italic_content_item()?;
        while self.try_parse(|p| {
            p.parse_italic_content_item()?;
            Some(())
        }).is_some() {}

        Some(())
    }

    /// PEG rule: ItalicContentItem -> Inline
    fn parse_italic_content_item(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            p.parse_italic_content_preferential_item()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_italic_plain_run()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_any_italic()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_line()?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: ItalicContentPreferentialItem -> Inline
    fn parse_italic_content_preferential_item(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            p.parse_whitespace()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_inline_code()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_timestamp_rules()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_maybe_references()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_user_mention()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_channel_mention()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_maybe_bold()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_maybe_strikethrough()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_italic_emoji()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_italic_emoticon()?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: ItalicEmoji -> Inline
    fn parse_italic_emoji(&mut self) -> Option<()> {
        self.parse_emoji()?;

        Some(())
    }

    /// PEG rule: ItalicEmoticon -> Inline
    fn parse_italic_emoticon(&mut self) -> Option<()> {
        self.parse_emoticon()?;
        self.lookahead(|p| {
            if p.try_parse(|p| {
                p.parse_emoticon_neighbor()?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.parse_italic_content_preferential_item()?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                let c0 = p.peek_char()?;
                if (c0 == '_') { p.advance(c0.len_utf8()); } else { return None; }

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            Some(())
        })?;

        Some(())
    }

    /// PEG rule: Bold -> Inline
    fn parse_bold(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            let c0 = p.peek_char()?;
            if (c0 == '*') { p.advance(c0.len_utf8()); } else { return None; }
            let c1 = p.peek_char()?;
            if (c1 == '*') { p.advance(c1.len_utf8()); } else { return None; }
            p.parse_bold_content()?;
            let c2 = p.peek_char()?;
            if (c2 == '*') { p.advance(c2.len_utf8()); } else { return None; }
            let c3 = p.peek_char()?;
            if (c3 == '*') { p.advance(c3.len_utf8()); } else { return None; }

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let c4 = p.peek_char()?;
            if (c4 == '*') { p.advance(c4.len_utf8()); } else { return None; }
            p.parse_bold_content()?;
            let c5 = p.peek_char()?;
            if (c5 == '*') { p.advance(c5.len_utf8()); } else { return None; }

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: BoldContent -> Inline
    fn parse_bold_content(&mut self) -> Option<()> {
        self.try_parse(|p| {
            p.start_node(SK::Bold);
            p.parse_bold_content_item()?;
            while p.try_parse(|p| {
                p.parse_bold_content_item()?;
                Some(())
            }).is_some() {}
            p.finish_node(SK::Bold);
            Some(())
        })?;

        Some(())
    }

    /// PEG rule: BoldContentPreferentialItem -> Inline
    fn parse_bold_content_preferential_item(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            p.parse_whitespace()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_inline_code()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_timestamp_rules()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_maybe_references()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_user_mention()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_channel_mention()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_maybe_italic()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_maybe_strikethrough()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_bold_emoji()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_bold_emoticon()?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: BoldContentItem -> Inline
    fn parse_bold_content_item(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            p.parse_bold_content_preferential_item()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_bold_plain_run()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_any_bold()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_line()?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: BoldEmoji -> Inline
    fn parse_bold_emoji(&mut self) -> Option<()> {
        self.parse_emoji()?;

        Some(())
    }

    /// PEG rule: BoldEmoticon -> Inline
    fn parse_bold_emoticon(&mut self) -> Option<()> {
        self.parse_emoticon()?;
        self.lookahead(|p| {
            if p.try_parse(|p| {
                p.parse_emoticon_neighbor()?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.parse_bold_content_preferential_item()?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            Some(())
        })?;

        Some(())
    }

    /// PEG rule: Strikethrough -> Inline
    fn parse_strikethrough(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            let c0 = p.peek_char()?;
            if (c0 == '~') { p.advance(c0.len_utf8()); } else { return None; }
            let c1 = p.peek_char()?;
            if (c1 == '~') { p.advance(c1.len_utf8()); } else { return None; }
            p.parse_strikethrough_content()?;
            let c2 = p.peek_char()?;
            if (c2 == '~') { p.advance(c2.len_utf8()); } else { return None; }
            let c3 = p.peek_char()?;
            if (c3 == '~') { p.advance(c3.len_utf8()); } else { return None; }

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let c4 = p.peek_char()?;
            if (c4 == '~') { p.advance(c4.len_utf8()); } else { return None; }
            p.parse_strikethrough_content()?;
            let c5 = p.peek_char()?;
            if (c5 == '~') { p.advance(c5.len_utf8()); } else { return None; }

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: StrikethroughContent -> Inline
    fn parse_strikethrough_content(&mut self) -> Option<()> {
        self.try_parse(|p| {
            p.start_node(SK::Strike);
            if p.try_parse(|p| {
                p.parse_strike_plain_run_full()?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.parse_escaped_timestamp_rules()?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.parse_timestamp_rules()?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.parse_whitespace()?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.parse_inline_code()?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.parse_maybe_references()?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.parse_user_mention()?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.parse_channel_mention()?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.parse_maybe_italic()?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.parse_maybe_bold()?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.parse_emoji()?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.parse_emoticon()?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.parse_any_strike()?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.parse_line()?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            while p.try_parse(|p| {
                if p.try_parse(|p| {
                    p.parse_strike_plain_run_full()?;

                    Some(())
                }).is_some() {
                } else if p.try_parse(|p| {
                    p.parse_escaped_timestamp_rules()?;

                    Some(())
                }).is_some() {
                } else if p.try_parse(|p| {
                    p.parse_timestamp_rules()?;

                    Some(())
                }).is_some() {
                } else if p.try_parse(|p| {
                    p.parse_whitespace()?;

                    Some(())
                }).is_some() {
                } else if p.try_parse(|p| {
                    p.parse_inline_code()?;

                    Some(())
                }).is_some() {
                } else if p.try_parse(|p| {
                    p.parse_maybe_references()?;

                    Some(())
                }).is_some() {
                } else if p.try_parse(|p| {
                    p.parse_user_mention()?;

                    Some(())
                }).is_some() {
                } else if p.try_parse(|p| {
                    p.parse_channel_mention()?;

                    Some(())
                }).is_some() {
                } else if p.try_parse(|p| {
                    p.parse_maybe_italic()?;

                    Some(())
                }).is_some() {
                } else if p.try_parse(|p| {
                    p.parse_maybe_bold()?;

                    Some(())
                }).is_some() {
                } else if p.try_parse(|p| {
                    p.parse_emoji()?;

                    Some(())
                }).is_some() {
                } else if p.try_parse(|p| {
                    p.parse_emoticon()?;

                    Some(())
                }).is_some() {
                } else if p.try_parse(|p| {
                    p.parse_any_strike()?;

                    Some(())
                }).is_some() {
                } else if p.try_parse(|p| {
                    p.parse_line()?;

                    Some(())
                }).is_some() {
                } else {
                    return None;
                }
                Some(())
            }).is_some() {}
            p.finish_node(SK::Strike);
            Some(())
        })?;

        Some(())
    }

    /// PEG rule: EmphasisWithWhitespace -> Inline
    fn parse_emphasis_with_whitespace(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            p.parse_asterisk_with_whitespace()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_underscore_with_whitespace()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_tilde_with_whitespace()?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: AsteriskWithWhitespace -> Inline
    fn parse_asterisk_with_whitespace(&mut self) -> Option<()> {
        let ev3 = self.pos;
        let text0_start = self.pos;
        self.expect_str("*")?;
        while self.try_parse(|p| {
            p.expect_str("*")?;
            Some(())
        }).is_some() {}
        let text0 = &self.input[text0_start..self.pos];
        let a = text0;
        let text1_start = self.pos;
        self.parse_space()?;
        while self.try_parse(|p| {
            p.parse_space()?;
            Some(())
        }).is_some() {}
        let text1 = &self.input[text1_start..self.pos];
        let w = text1;
        let text2_start = self.pos;
        self.expect_str("*")?;
        while self.try_parse(|p| {
            p.expect_str("*")?;
            Some(())
        }).is_some() {}
        let text2 = &self.input[text2_start..self.pos];
        let b = text2;
        self.emit_text(ev3, self.pos);

        Some(())
    }

    /// PEG rule: UnderscoreWithWhitespace -> Inline
    fn parse_underscore_with_whitespace(&mut self) -> Option<()> {
        let ev3 = self.pos;
        let text0_start = self.pos;
        self.expect_str("_")?;
        while self.try_parse(|p| {
            p.expect_str("_")?;
            Some(())
        }).is_some() {}
        let text0 = &self.input[text0_start..self.pos];
        let a = text0;
        let text1_start = self.pos;
        self.parse_space()?;
        while self.try_parse(|p| {
            p.parse_space()?;
            Some(())
        }).is_some() {}
        let text1 = &self.input[text1_start..self.pos];
        let w = text1;
        let text2_start = self.pos;
        self.expect_str("_")?;
        while self.try_parse(|p| {
            p.expect_str("_")?;
            Some(())
        }).is_some() {}
        let text2 = &self.input[text2_start..self.pos];
        let b = text2;
        self.emit_text(ev3, self.pos);

        Some(())
    }

    /// PEG rule: TildeWithWhitespace -> Inline
    fn parse_tilde_with_whitespace(&mut self) -> Option<()> {
        let ev3 = self.pos;
        let text0_start = self.pos;
        self.expect_str("~")?;
        while self.try_parse(|p| {
            p.expect_str("~")?;
            Some(())
        }).is_some() {}
        let text0 = &self.input[text0_start..self.pos];
        let a = text0;
        let text1_start = self.pos;
        self.parse_space()?;
        while self.try_parse(|p| {
            p.parse_space()?;
            Some(())
        }).is_some() {}
        let text1 = &self.input[text1_start..self.pos];
        let w = text1;
        let text2_start = self.pos;
        self.expect_str("~")?;
        while self.try_parse(|p| {
            p.expect_str("~")?;
            Some(())
        }).is_some() {}
        let text2 = &self.input[text2_start..self.pos];
        let b = text2;
        self.emit_text(ev3, self.pos);

        Some(())
    }

    /// PEG rule: UserMention -> Vec<Inline>
    fn parse_user_mention(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            p.parse_text()?;
            let at_start = p.pos;
            p.expect_str("@")?;
            while p.try_parse(|p| { p.expect_str("@")?; Some(()) }).is_some() {}
            p.parse_alpha_numeric_char()?;
            p.emit_text(at_start, p.pos);
            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_user_mention_direct()?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: BigEmoji -> Vec<Node>
    fn parse_big_emoji(&mut self) -> Option<()> {
        while self.try_parse(|p| {
            if p.try_parse(|p| {
                p.parse_end_of_line()?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.parse_space()?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            Some(())
        }).is_some() {}
        let mut _count = 0usize;
        for _ in 0..1 {
            if self.try_parse(|p| {
                p.parse_emoji()?;

                Some(())
            }).is_some() {
            } else if self.try_parse(|p| {
                p.parse_emoticon()?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            while self.try_parse(|p| {
                if p.try_parse(|p| {
                    p.parse_end_of_line()?;

                    Some(())
                }).is_some() {
                } else if p.try_parse(|p| {
                    p.parse_space()?;

                    Some(())
                }).is_some() {
                } else {
                    return None;
                }
                Some(())
            }).is_some() {}
            _count += 1;
        }
        for _ in 0..2 {
            if self.try_parse(|p| {
            if p.try_parse(|p| {
                p.parse_emoji()?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.parse_emoticon()?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            while p.try_parse(|p| {
                if p.try_parse(|p| {
                    p.parse_end_of_line()?;

                    Some(())
                }).is_some() {
                } else if p.try_parse(|p| {
                    p.parse_space()?;

                    Some(())
                }).is_some() {
                } else {
                    return None;
                }
                Some(())
            }).is_some() {}
                Some(())
            }).is_none() { break; }
            _count += 1;
        }
        if _count < 1 { return None; }
                // JS: return [bigEmoji(es)];


        Some(())
    }

    /// PEG rule: Emoji -> Inline
    fn parse_emoji(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            p.parse_emoji_short_code()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_unicode_emoji()?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: EmoticonNeighbor -> Inline
    fn parse_emoticon_neighbor(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            p.parse_end_of_line()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_whitespace()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let c0 = p.peek_char()?;
            if (c0 == '*') { p.advance(c0.len_utf8()); } else { return None; }

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.negative_lookahead(|p| {
                p.any_char()?;
                Some(())
            })?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: EmoticonLT -> Inline
    fn parse_emoticon_lt(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            let text0_start = p.pos;
            p.expect_str("</3")?;
            let text0 = &p.input[text0_start..p.pos];
            let e = text0;
                        // JS: return emoticon(e, 'broken_heart');


            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let text1_start = p.pos;
            p.expect_str("<3")?;
            let text1 = &p.input[text1_start..p.pos];
            let e = text1;
                        // JS: return emoticon(e, 'heart');


            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: EmoticonColon -> Inline
    fn parse_emoticon_colon(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            let text0_start = p.pos;
            if p.try_parse(|p| {
                p.expect_str(":-D")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str(":D")?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            let text0 = &p.input[text0_start..p.pos];
            let e = text0;
                        // JS: return emoticon(e, 'smiley');


            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let text1_start = p.pos;
            if p.try_parse(|p| {
                p.expect_str(":')")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str(":'-)")?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            let text1 = &p.input[text1_start..p.pos];
            let e = text1;
                        // JS: return emoticon(e, 'joy');


            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let text2_start = p.pos;
            if p.try_parse(|p| {
                p.expect_str(":-)")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str(":)")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str(":]")?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            let text2 = &p.input[text2_start..p.pos];
            let e = text2;
                        // JS: return emoticon(e, 'slight_smile');


            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let text3_start = p.pos;
            if p.try_parse(|p| {
                p.expect_str(":-*")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str(":*")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str(":^*")?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            let text3 = &p.input[text3_start..p.pos];
            let e = text3;
                        // JS: return emoticon(e, 'kissing_heart');


            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let text4_start = p.pos;
            if p.try_parse(|p| {
                p.expect_str(":-P")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str(":P")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str(":-Þ")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str(":Þ")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str(":-b")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str(":b")?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            let text4 = &p.input[text4_start..p.pos];
            let e = text4;
                        // JS: return emoticon(e, 'stuck_out_tongue');


            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let text5_start = p.pos;
            if p.try_parse(|p| {
                p.expect_str(":-(")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str(":(")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str(":-[")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str(":[")?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            let text5 = &p.input[text5_start..p.pos];
            let e = text5;
                        // JS: return emoticon(e, 'disappointed');


            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let text6_start = p.pos;
            if p.try_parse(|p| {
                p.expect_str(":-/")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str(":-.")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str(":/")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str(":\\")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str(":L")?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            let text6 = &p.input[text6_start..p.pos];
            let e = text6;
                        // JS: return emoticon(e, 'confused');


            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let text7_start = p.pos;
            if p.try_parse(|p| {
                p.expect_str(":'(")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str("':-(")?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            let text7 = &p.input[text7_start..p.pos];
            let e = text7;
                        // JS: return emoticon(e, 'cry');


            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let text8_start = p.pos;
            p.expect_str(":@")?;
            let text8 = &p.input[text8_start..p.pos];
            let e = text8;
                        // JS: return emoticon(e, 'angry');


            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let text9_start = p.pos;
            p.expect_str(":$")?;
            let text9 = &p.input[text9_start..p.pos];
            let e = text9;
                        // JS: return emoticon(e, 'flushed');


            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let text10_start = p.pos;
            if p.try_parse(|p| {
                p.expect_str(":-X")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str(":X")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str(":-#")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str(":#")?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            let text10 = &p.input[text10_start..p.pos];
            let e = text10;
                        // JS: return emoticon(e, 'no_mouth');


            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let text11_start = p.pos;
            if p.try_parse(|p| {
                p.expect_str(":-O")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str(":O")?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            let text11 = &p.input[text11_start..p.pos];
            let e = text11;
                        // JS: return emoticon(e, 'open_mouth');


            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: EmoticonEquals -> Inline
    fn parse_emoticon_equals(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            let text0_start = p.pos;
            p.expect_str("=D")?;
            let text0 = &p.input[text0_start..p.pos];
            let e = text0;
                        // JS: return emoticon(e, 'smiley');


            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let text1_start = p.pos;
            if p.try_parse(|p| {
                p.expect_str("=]")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str("=)")?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            let text1 = &p.input[text1_start..p.pos];
            let e = text1;
                        // JS: return emoticon(e, 'slight_smile');


            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let text2_start = p.pos;
            p.expect_str("=*")?;
            let text2 = &p.input[text2_start..p.pos];
            let e = text2;
                        // JS: return emoticon(e, 'kissing_heart');


            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let text3_start = p.pos;
            p.expect_str("=P")?;
            let text3 = &p.input[text3_start..p.pos];
            let e = text3;
                        // JS: return emoticon(e, 'stuck_out_tongue');


            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let text4_start = p.pos;
            p.expect_str("=(")?;
            let text4 = &p.input[text4_start..p.pos];
            let e = text4;
                        // JS: return emoticon(e, 'disappointed');


            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let text5_start = p.pos;
            if p.try_parse(|p| {
                p.expect_str("=/")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str("=\\")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str("=L")?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            let text5 = &p.input[text5_start..p.pos];
            let e = text5;
                        // JS: return emoticon(e, 'confused');


            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let text6_start = p.pos;
            p.expect_str("=$")?;
            let text6 = &p.input[text6_start..p.pos];
            let e = text6;
                        // JS: return emoticon(e, 'flushed');


            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let text7_start = p.pos;
            if p.try_parse(|p| {
                p.expect_str("=X")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str("=#")?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            let text7 = &p.input[text7_start..p.pos];
            let e = text7;
                        // JS: return emoticon(e, 'no_mouth');


            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: EmoticonGT -> Inline
    fn parse_emoticon_gt(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            let text0_start = p.pos;
            if p.try_parse(|p| {
                p.expect_str(">:)")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str(">;)")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str(">:-)")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str(">=)")?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            let text0 = &p.input[text0_start..p.pos];
            let e = text0;
                        // JS: return emoticon(e, 'laughing');


            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let text1_start = p.pos;
            p.expect_str(">.<")?;
            let text1 = &p.input[text1_start..p.pos];
            let e = text1;
                        // JS: return emoticon(e, 'persevere');


            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let text2_start = p.pos;
            p.expect_str(">:P")?;
            let text2 = &p.input[text2_start..p.pos];
            let e = text2;
                        // JS: return emoticon(e, 'stuck_out_tongue_winking_eye');


            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let text3_start = p.pos;
            if p.try_parse(|p| {
                p.expect_str(">:\\")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str(">;/")?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            let text3 = &p.input[text3_start..p.pos];
            let e = text3;
                        // JS: return emoticon(e, 'confused');


            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let text4_start = p.pos;
            if p.try_parse(|p| {
                p.expect_str(">:(")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str(">:-(")?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            let text4 = &p.input[text4_start..p.pos];
            let e = text4;
                        // JS: return emoticon(e, 'angry');


            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let text5_start = p.pos;
            p.expect_str(">:[")?;
            let text5 = &p.input[text5_start..p.pos];
            let e = text5;
                        // JS: return emoticon(e, 'disappointed');


            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let text6_start = p.pos;
            p.expect_str(">:O")?;
            let text6 = &p.input[text6_start..p.pos];
            let e = text6;
                        // JS: return emoticon(e, 'open_mouth');


            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: EmoticonApostrophe -> Inline
    fn parse_emoticon_apostrophe(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            let text0_start = p.pos;
            if p.try_parse(|p| {
                p.expect_str("':)")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str("':-)")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str("'=)")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str("':D")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str("':-D")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str("'=D")?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            let text0 = &p.input[text0_start..p.pos];
            let e = text0;
                        // JS: return emoticon(e, 'sweat_smile');


            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let text1_start = p.pos;
            if p.try_parse(|p| {
                p.expect_str("':(")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str("':-(")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str("'=(")?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            let text1 = &p.input[text1_start..p.pos];
            let e = text1;
                        // JS: return emoticon(e, 'sweat');


            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: EmoticonO -> Inline
    fn parse_emoticon_o(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            let text0_start = p.pos;
            if p.try_parse(|p| {
                p.expect_str("O:-)")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str("O:)")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str("O;-)")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str("O=)")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str("O:-3")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str("O:3")?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            let text0 = &p.input[text0_start..p.pos];
            let e = text0;
                        // JS: return emoticon(e, 'innocent');


            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let text1_start = p.pos;
            p.expect_str("O_O")?;
            let text1 = &p.input[text1_start..p.pos];
            let e = text1;
                        // JS: return emoticon(e, 'open_mouth');


            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: EmoticonZero -> Inline
    fn parse_emoticon_zero(&mut self) -> Option<()> {
        let text0_start = self.pos;
        if self.try_parse(|p| {
            p.expect_str("0:-3")?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.expect_str("0:3")?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.expect_str("0:-)")?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.expect_str("0:)")?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.expect_str("0;^)")?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.expect_str("0;-)")?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }
        let text0 = &self.input[text0_start..self.pos];
        let e = text0;
                // JS: return emoticon(e, 'innocent');


        Some(())
    }

    /// PEG rule: EmoticonSemicolon -> Inline
    fn parse_emoticon_semicolon(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            let text0_start = p.pos;
            if p.try_parse(|p| {
                p.expect_str(";)")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str(";-)")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str(";-]")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str(";]")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str(";D")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str(";^)")?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            let text0 = &p.input[text0_start..p.pos];
            let e = text0;
                        // JS: return emoticon(e, 'wink');


            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let text1_start = p.pos;
            if p.try_parse(|p| {
                p.expect_str(";(")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str(";-(")?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            let text1 = &p.input[text1_start..p.pos];
            let e = text1;
                        // JS: return emoticon(e, 'cry');


            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: EmoticonAsterisk -> Inline
    fn parse_emoticon_asterisk(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            let text0_start = p.pos;
            if p.try_parse(|p| {
                p.expect_str("*-)")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str("*)")?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            let text0 = &p.input[text0_start..p.pos];
            let e = text0;
                        // JS: return emoticon(e, 'wink');


            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let text1_start = p.pos;
            if p.try_parse(|p| {
                p.expect_str("*\\0/*")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str("*\\O/*")?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            let text1 = &p.input[text1_start..p.pos];
            let e = text1;
                        // JS: return emoticon(e, 'person_gesturing_ok');


            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: EmoticonB -> Inline
    fn parse_emoticon_b(&mut self) -> Option<()> {
        let text0_start = self.pos;
        if self.try_parse(|p| {
            p.expect_str("B-)")?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.expect_str("B)")?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.expect_str("B-D")?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }
        let text0 = &self.input[text0_start..self.pos];
        let e = text0;
                // JS: return emoticon(e, 'sunglasses');


        Some(())
    }

    /// PEG rule: Emoticon8 -> Inline
    fn parse_emoticon8(&mut self) -> Option<()> {
        let text0_start = self.pos;
        if self.try_parse(|p| {
            p.expect_str("8)")?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.expect_str("8-)")?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.expect_str("8-D")?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }
        let text0 = &self.input[text0_start..self.pos];
        let e = text0;
                // JS: return emoticon(e, 'sunglasses');


        Some(())
    }

    /// PEG rule: EmoticonD -> Inline
    fn parse_emoticon_d(&mut self) -> Option<()> {
        let text0_start = self.pos;
        self.expect_str("D:")?;
        let text0 = &self.input[text0_start..self.pos];
        let e = text0;
                // JS: return emoticon(e, 'fearful');


        Some(())
    }

    /// PEG rule: EmoticonX -> Inline
    fn parse_emoticon_x(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            let text0_start = p.pos;
            p.expect_str("X-P")?;
            let text0 = &p.input[text0_start..p.pos];
            let e = text0;
                        // JS: return emoticon(e, 'stuck_out_tongue_winking_eye');


            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let text1_start = p.pos;
            if p.try_parse(|p| {
                p.expect_str("X)")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.expect_str("X-)")?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            let text1 = &p.input[text1_start..p.pos];
            let e = text1;
                        // JS: return emoticon(e, 'dizzy_face');


            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: EmoticonHash -> Inline
    fn parse_emoticon_hash(&mut self) -> Option<()> {
        let text0_start = self.pos;
        if self.try_parse(|p| {
            p.expect_str("#-)")?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.expect_str("#)")?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }
        let text0 = &self.input[text0_start..self.pos];
        let e = text0;
                // JS: return emoticon(e, 'dizzy_face');


        Some(())
    }

    /// PEG rule: EmoticonPercent -> Inline
    fn parse_emoticon_percent(&mut self) -> Option<()> {
        let text0_start = self.pos;
        if self.try_parse(|p| {
            p.expect_str("%-)")?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.expect_str("%)")?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }
        let text0 = &self.input[text0_start..self.pos];
        let e = text0;
                // JS: return emoticon(e, 'dizzy_face');


        Some(())
    }

    /// PEG rule: EmoticonParen -> Inline
    fn parse_emoticon_paren(&mut self) -> Option<()> {
        let text0_start = self.pos;
        self.expect_str("(y)")?;
        let text0 = &self.input[text0_start..self.pos];
        let e = text0;
                // JS: return emoticon(e, 'thumbsup');


        Some(())
    }

    /// PEG rule: EmoticonDash -> Inline
    fn parse_emoticon_dash(&mut self) -> Option<()> {
        let text0_start = self.pos;
        if self.try_parse(|p| {
            p.expect_str("-___-")?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.expect_str("-__-")?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.expect_str("-_-")?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }
        let text0 = &self.input[text0_start..self.pos];
        let e = text0;
                // JS: return emoticon(e, 'expressionless');


        Some(())
    }

    /// PEG rule: EmoticonBackslash -> Inline
    fn parse_emoticon_backslash(&mut self) -> Option<()> {
        let text0_start = self.pos;
        if self.try_parse(|p| {
            p.expect_str("\\0\\/")?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.expect_str("\\O\\/")?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }
        let text0 = &self.input[text0_start..self.pos];
        let e = text0;
                // JS: return emoticon(e, 'person_gesturing_ok');


        Some(())
    }

    /// PEG rule: InlineCode -> Inline
    fn parse_inline_code(&mut self) -> Option<()> {
        let ev3 = self.pos;
        self.expect_str("`")?;
        let text2_start = self.pos;
        let c1 = self.peek_char()?;
        if !(c1 == '`' || c1 == '\n') { self.advance(c1.len_utf8()); } else { return None; }
        while self.try_parse(|p| {
            let c0 = p.peek_char()?;
            if !(c0 == '`' || c0 == '\n') { p.advance(c0.len_utf8()); } else { return None; }
            Some(())
        }).is_some() {}
        let text2 = &self.input[text2_start..self.pos];
        let text = text2;
        let content_end = self.pos;
        self.expect_str("`")?;
        self.emit_leaf(SK::InlineCode, text2_start, content_end);

        Some(())
    }

    /// PEG rule: Color -> Inline
    fn parse_color(&mut self) -> Option<()> {
        if !self.config.colors { return None; }
        self.expect_str("color:#")?;
        self.parse_color_rgba_tuple()?;
        self.negative_lookahead(|p| {
            p.parse_any_text()?;
            Some(())
        })?;
                // JS: return color(...rgba);


        Some(())
    }

    /// PEG rule: ColorRGBATuple -> Inline
    fn parse_color_rgba_tuple(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            let mut _count = 0usize;
            for _ in 0..3 {
                p.parse_hex_byte()?;
                _count += 1;
            }
            for _ in 0..1 {
                if p.try_parse(|p| {
                p.parse_hex_byte()?;
                    Some(())
                }).is_none() { break; }
                _count += 1;
            }
            if _count < 3 { return None; }

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            let mut _count = 0usize;
            for _ in 0..3 {
                p.parse_hex_nible()?;
                _count += 1;
            }
            for _ in 0..1 {
                if p.try_parse(|p| {
                p.parse_hex_nible()?;
                    Some(())
                }).is_none() { break; }
                _count += 1;
            }
            if _count < 3 { return None; }

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: AnyText -> Inline
    fn parse_any_text(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            let c0 = p.peek_char()?;
            if ((c0 >= ' ' && c0 <= '\'') || (c0 >= '+' && c0 <= '@') || (c0 >= 'A' && c0 <= 'Z') || (c0 >= 'a' && c0 <= 'z')) { p.advance(c0.len_utf8()); } else { return None; }

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_non_ascii()?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    fn is_peg_any_text_char(c: char) -> bool {
        let v = c as u32;
        matches!(v, 0x20..=0x27 | 0x2B..=0x40 | 0x41..=0x5A | 0x61..=0x7A) || v >= 0x80
    }

    fn parse_text(&mut self) -> Option<()> {
        let ev0 = self.pos;
        let c = self.peek_char()?;
        if !Self::is_peg_any_text_char(c) { return None; }
        self.advance(c.len_utf8());
        self.emit_text(ev0, self.pos);
        Some(())
    }

    /// PEG rule: Line -> Inline
    fn parse_line(&mut self) -> Option<()> {
        let ev0 = self.pos;
        self.parse_line_structure()?;
        self.emit_text(ev0, self.pos);

        Some(())
    }

    /// PEG rule: LineStructure -> Inline
    fn parse_line_structure(&mut self) -> Option<()> {
        let text0_start = self.pos;
        while self.try_parse(|p| {
            p.parse_space()?;
            Some(())
        }).is_some() {}
        let text0 = &self.input[text0_start..self.pos];
        let head = text0;
        let text1_start = self.pos;
        self.parse_any_text()?;
        while self.try_parse(|p| {
            p.parse_any_text()?;
            Some(())
        }).is_some() {}
        let text1 = &self.input[text1_start..self.pos];
        let text = text1;
        let text2_start = self.pos;
        while self.try_parse(|p| {
            p.parse_space()?;
            Some(())
        }).is_some() {}
        let text2 = &self.input[text2_start..self.pos];
        let tail = text2;
                // JS: return head + text + tail;


        Some(())
    }

    /// PEG rule: UTF8NamesValidation -> Inline
    fn parse_utf8names_validation(&mut self) -> Option<()> {
        let text2_start = self.pos;
        if self.try_parse(|p| {
            let c1 = p.peek_char()?;
            if (c1 == '-' || c1 == '_' || c1 == '.') { p.advance(c1.len_utf8()); } else { return None; }

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_alpha_numeric_char()?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }
        while self.try_parse(|p| {
            if p.try_parse(|p| {
                let c0 = p.peek_char()?;
                if (c0 == '-' || c0 == '_' || c0 == '.') { p.advance(c0.len_utf8()); } else { return None; }

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                p.parse_alpha_numeric_char()?;

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            Some(())
        }).is_some() {}
        let text2 = &self.input[text2_start..self.pos];

        Some(())
    }

    /// PEG rule: NonASCII -> Inline
    fn parse_non_ascii(&mut self) -> Option<()> {
        let c0 = self.peek_char()?;
        if ((c0 >= '\u{80}' && c0 <= '\u{ffff}')) { self.advance(c0.len_utf8()); } else { return None; }

        Some(())
    }

    /// PEG rule: Unicode -> Inline
    fn parse_unicode(&mut self) -> Option<()> {
        self.expect_str("\\")?;
        let text0_start = self.pos;
        let mut _count = 0usize;
        for _ in 0..1 {
            self.parse_hex_digit()?;
            _count += 1;
        }
        for _ in 0..5 {
            if self.try_parse(|p| {
            p.parse_hex_digit()?;
                Some(())
            }).is_none() { break; }
            _count += 1;
        }
        if _count < 1 { return None; }
        let text0 = &self.input[text0_start..self.pos];
        let digits = text0;
        self.try_parse(|p| {
            if p.try_parse(|p| {
                p.expect_str("\r\n")?;

                Some(())
            }).is_some() {
            } else if p.try_parse(|p| {
                let c1 = p.peek_char()?;
                if (c1 == ' ' || c1 == '\t' || c1 == '\r' || c1 == '\n' || c1 == '\u{c}') { p.advance(c1.len_utf8()); } else { return None; }

                Some(())
            }).is_some() {
            } else {
                return None;
            }
            Some(())
        });
                // JS: return String.fromCharCode(parseInt(Digits, 16));


        Some(())
    }

    /// PEG rule: Safe -> Inline
    fn parse_safe(&mut self) -> Option<()> {
        let c0 = self.peek_char()?;
        if (c0 == '$' || c0 == '@' || c0 == '&' || c0 == '+' || c0 == '_' || c0 == '_' || c0 == '#' || c0 == '?' || c0 == '-') { self.advance(c0.len_utf8()); } else { return None; }

        Some(())
    }

    /// PEG rule: Extra -> Inline
    fn parse_extra(&mut self) -> Option<()> {
        let c0 = self.peek_char()?;
        if (c0 == '.' || c0 == ',' || c0 == '!' || c0 == '%' || c0 == '~' || c0 == '*' || c0 == '"' || c0 == '\'' || c0 == ':' || c0 == ';' || c0 == '(' || c0 == ')' || c0 == '=' || c0 == '~') { self.advance(c0.len_utf8()); } else { return None; }

        Some(())
    }

    /// PEG rule: HexNible -> usize
    fn parse_hex_nible(&mut self) -> Option<()> {
        self.parse_hex_digit()?;
                // JS: return parseInt(a + a, 16);


        Some(())
    }

    /// PEG rule: HexByte -> usize
    fn parse_hex_byte(&mut self) -> Option<()> {
        self.parse_hex_digit()?;
        self.parse_hex_digit()?;
                // JS: return parseInt(a + b, 16);


        Some(())
    }

    /// PEG rule: AlphaNumericOrMarkChar -> Inline
    fn parse_alpha_numeric_or_mark_char(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            p.parse_alpha_or_mark_char()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_decimal_number_char()?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: AlphaOrMarkChar -> Inline
    fn parse_alpha_or_mark_char(&mut self) -> Option<()> {
        if self.try_parse(|p| {
            p.parse_alpha_char()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_emoji_char()?;

            Some(())
        }).is_some() {
        } else if self.try_parse(|p| {
            p.parse_mark_char()?;

            Some(())
        }).is_some() {
        } else {
            return None;
        }

        Some(())
    }

    /// PEG rule: AlphaChar -> Inline
    fn parse_alpha_char(&mut self) -> Option<()> {
        let c0 = self.peek_char()?;
        if ((c0 >= 'A' && c0 <= 'Z') || (c0 >= 'a' && c0 <= 'z') || c0 == '\u{aa}' || c0 == '\u{b5}' || c0 == '\u{ba}' || (c0 >= '\u{c0}' && c0 <= '\u{d6}') || (c0 >= '\u{d8}' && c0 <= '\u{f6}') || (c0 >= '\u{f8}' && c0 <= '\u{2c1}') || (c0 >= '\u{2c6}' && c0 <= '\u{2d1}') || (c0 >= '\u{2e0}' && c0 <= '\u{2e4}') || c0 == '\u{2ec}' || c0 == '\u{2ee}' || (c0 >= '\u{370}' && c0 <= '\u{374}') || c0 == '\u{376}' || c0 == '\u{377}' || (c0 >= '\u{37a}' && c0 <= '\u{37d}') || c0 == '\u{37f}' || c0 == '\u{386}' || (c0 >= '\u{388}' && c0 <= '\u{38a}') || c0 == '\u{38c}' || (c0 >= '\u{38e}' && c0 <= '\u{3a1}') || (c0 >= '\u{3a3}' && c0 <= '\u{3f5}') || (c0 >= '\u{3f7}' && c0 <= '\u{481}') || (c0 >= '\u{48a}' && c0 <= '\u{52f}') || (c0 >= '\u{531}' && c0 <= '\u{556}') || c0 == '\u{559}' || (c0 >= '\u{561}' && c0 <= '\u{587}') || (c0 >= '\u{5d0}' && c0 <= '\u{5ea}') || (c0 >= '\u{5f0}' && c0 <= '\u{5f2}') || (c0 >= '\u{620}' && c0 <= '\u{64a}') || c0 == '\u{66e}' || c0 == '\u{66f}' || (c0 >= '\u{671}' && c0 <= '\u{6d3}') || c0 == '\u{6d5}' || c0 == '\u{6e5}' || c0 == '\u{6e6}' || c0 == '\u{6ee}' || c0 == '\u{6ef}' || (c0 >= '\u{6fa}' && c0 <= '\u{6fc}') || c0 == '\u{6ff}' || c0 == '\u{710}' || (c0 >= '\u{712}' && c0 <= '\u{72f}') || (c0 >= '\u{74d}' && c0 <= '\u{7a5}') || c0 == '\u{7b1}' || (c0 >= '\u{7ca}' && c0 <= '\u{7ea}') || c0 == '\u{7f4}' || c0 == '\u{7f5}' || c0 == '\u{7fa}' || (c0 >= '\u{800}' && c0 <= '\u{815}') || c0 == '\u{81a}' || c0 == '\u{824}' || c0 == '\u{828}' || (c0 >= '\u{840}' && c0 <= '\u{858}') || (c0 >= '\u{8a0}' && c0 <= '\u{8b4}') || (c0 >= '\u{8b6}' && c0 <= '\u{8bd}') || (c0 >= '\u{904}' && c0 <= '\u{939}') || c0 == '\u{93d}' || c0 == '\u{950}' || (c0 >= '\u{958}' && c0 <= '\u{961}') || (c0 >= '\u{971}' && c0 <= '\u{980}') || (c0 >= '\u{985}' && c0 <= '\u{98c}') || c0 == '\u{98f}' || c0 == '\u{990}' || (c0 >= '\u{993}' && c0 <= '\u{9a8}') || (c0 >= '\u{9aa}' && c0 <= '\u{9b0}') || c0 == '\u{9b2}' || (c0 >= '\u{9b6}' && c0 <= '\u{9b9}') || c0 == '\u{9bd}' || c0 == '\u{9ce}' || c0 == '\u{9dc}' || c0 == '\u{9dd}' || (c0 >= '\u{9df}' && c0 <= '\u{9e1}') || c0 == '\u{9f0}' || c0 == '\u{9f1}' || (c0 >= '\u{a05}' && c0 <= '\u{a0a}') || c0 == '\u{a0f}' || c0 == '\u{a10}' || (c0 >= '\u{a13}' && c0 <= '\u{a28}') || (c0 >= '\u{a2a}' && c0 <= '\u{a30}') || c0 == '\u{a32}' || c0 == '\u{a33}' || c0 == '\u{a35}' || c0 == '\u{a36}' || c0 == '\u{a38}' || c0 == '\u{a39}' || (c0 >= '\u{a59}' && c0 <= '\u{a5c}') || c0 == '\u{a5e}' || (c0 >= '\u{a72}' && c0 <= '\u{a74}') || (c0 >= '\u{a85}' && c0 <= '\u{a8d}') || (c0 >= '\u{a8f}' && c0 <= '\u{a91}') || (c0 >= '\u{a93}' && c0 <= '\u{aa8}') || (c0 >= '\u{aaa}' && c0 <= '\u{ab0}') || c0 == '\u{ab2}' || c0 == '\u{ab3}' || (c0 >= '\u{ab5}' && c0 <= '\u{ab9}') || c0 == '\u{abd}' || c0 == '\u{ad0}' || c0 == '\u{ae0}' || c0 == '\u{ae1}' || c0 == '\u{af9}' || (c0 >= '\u{b05}' && c0 <= '\u{b0c}') || c0 == '\u{b0f}' || c0 == '\u{b10}' || (c0 >= '\u{b13}' && c0 <= '\u{b28}') || (c0 >= '\u{b2a}' && c0 <= '\u{b30}') || c0 == '\u{b32}' || c0 == '\u{b33}' || (c0 >= '\u{b35}' && c0 <= '\u{b39}') || c0 == '\u{b3d}' || c0 == '\u{b5c}' || c0 == '\u{b5d}' || (c0 >= '\u{b5f}' && c0 <= '\u{b61}') || c0 == '\u{b71}' || c0 == '\u{b83}' || (c0 >= '\u{b85}' && c0 <= '\u{b8a}') || (c0 >= '\u{b8e}' && c0 <= '\u{b90}') || (c0 >= '\u{b92}' && c0 <= '\u{b95}') || c0 == '\u{b99}' || c0 == '\u{b9a}' || c0 == '\u{b9c}' || c0 == '\u{b9e}' || c0 == '\u{b9f}' || c0 == '\u{ba3}' || c0 == '\u{ba4}' || (c0 >= '\u{ba8}' && c0 <= '\u{baa}') || (c0 >= '\u{bae}' && c0 <= '\u{bb9}') || c0 == '\u{bd0}' || (c0 >= '\u{c05}' && c0 <= '\u{c0c}') || (c0 >= '\u{c0e}' && c0 <= '\u{c10}') || (c0 >= '\u{c12}' && c0 <= '\u{c28}') || (c0 >= '\u{c2a}' && c0 <= '\u{c39}') || c0 == '\u{c3d}' || (c0 >= '\u{c58}' && c0 <= '\u{c5a}') || c0 == '\u{c60}' || c0 == '\u{c61}' || c0 == '\u{c80}' || (c0 >= '\u{c85}' && c0 <= '\u{c8c}') || (c0 >= '\u{c8e}' && c0 <= '\u{c90}') || (c0 >= '\u{c92}' && c0 <= '\u{ca8}') || (c0 >= '\u{caa}' && c0 <= '\u{cb3}') || (c0 >= '\u{cb5}' && c0 <= '\u{cb9}') || c0 == '\u{cbd}' || c0 == '\u{cde}' || c0 == '\u{ce0}' || c0 == '\u{ce1}' || c0 == '\u{cf1}' || c0 == '\u{cf2}' || (c0 >= '\u{d05}' && c0 <= '\u{d0c}') || (c0 >= '\u{d0e}' && c0 <= '\u{d10}') || (c0 >= '\u{d12}' && c0 <= '\u{d3a}') || c0 == '\u{d3d}' || c0 == '\u{d4e}' || (c0 >= '\u{d54}' && c0 <= '\u{d56}') || (c0 >= '\u{d5f}' && c0 <= '\u{d61}') || (c0 >= '\u{d7a}' && c0 <= '\u{d7f}') || (c0 >= '\u{d85}' && c0 <= '\u{d96}') || (c0 >= '\u{d9a}' && c0 <= '\u{db1}') || (c0 >= '\u{db3}' && c0 <= '\u{dbb}') || c0 == '\u{dbd}' || (c0 >= '\u{dc0}' && c0 <= '\u{dc6}') || (c0 >= '\u{e01}' && c0 <= '\u{e30}') || c0 == '\u{e32}' || c0 == '\u{e33}' || (c0 >= '\u{e40}' && c0 <= '\u{e46}') || c0 == '\u{e81}' || c0 == '\u{e82}' || c0 == '\u{e84}' || c0 == '\u{e87}' || c0 == '\u{e88}' || c0 == '\u{e8a}' || c0 == '\u{e8d}' || (c0 >= '\u{e94}' && c0 <= '\u{e97}') || (c0 >= '\u{e99}' && c0 <= '\u{e9f}') || (c0 >= '\u{ea1}' && c0 <= '\u{ea3}') || c0 == '\u{ea5}' || c0 == '\u{ea7}' || c0 == '\u{eaa}' || c0 == '\u{eab}' || (c0 >= '\u{ead}' && c0 <= '\u{eb0}') || c0 == '\u{eb2}' || c0 == '\u{eb3}' || c0 == '\u{ebd}' || (c0 >= '\u{ec0}' && c0 <= '\u{ec4}') || c0 == '\u{ec6}' || (c0 >= '\u{edc}' && c0 <= '\u{edf}') || c0 == '\u{f00}' || (c0 >= '\u{f40}' && c0 <= '\u{f47}') || (c0 >= '\u{f49}' && c0 <= '\u{f6c}') || (c0 >= '\u{f88}' && c0 <= '\u{f8c}') || (c0 >= '\u{1000}' && c0 <= '\u{102a}') || c0 == '\u{103f}' || (c0 >= '\u{1050}' && c0 <= '\u{1055}') || (c0 >= '\u{105a}' && c0 <= '\u{105d}') || c0 == '\u{1061}' || c0 == '\u{1065}' || c0 == '\u{1066}' || (c0 >= '\u{106e}' && c0 <= '\u{1070}') || (c0 >= '\u{1075}' && c0 <= '\u{1081}') || c0 == '\u{108e}' || (c0 >= '\u{10a0}' && c0 <= '\u{10c5}') || c0 == '\u{10c7}' || c0 == '\u{10cd}' || (c0 >= '\u{10d0}' && c0 <= '\u{10fa}') || (c0 >= '\u{10fc}' && c0 <= '\u{1248}') || (c0 >= '\u{124a}' && c0 <= '\u{124d}') || (c0 >= '\u{1250}' && c0 <= '\u{1256}') || c0 == '\u{1258}' || (c0 >= '\u{125a}' && c0 <= '\u{125d}') || (c0 >= '\u{1260}' && c0 <= '\u{1288}') || (c0 >= '\u{128a}' && c0 <= '\u{128d}') || (c0 >= '\u{1290}' && c0 <= '\u{12b0}') || (c0 >= '\u{12b2}' && c0 <= '\u{12b5}') || (c0 >= '\u{12b8}' && c0 <= '\u{12be}') || c0 == '\u{12c0}' || (c0 >= '\u{12c2}' && c0 <= '\u{12c5}') || (c0 >= '\u{12c8}' && c0 <= '\u{12d6}') || (c0 >= '\u{12d8}' && c0 <= '\u{1310}') || (c0 >= '\u{1312}' && c0 <= '\u{1315}') || (c0 >= '\u{1318}' && c0 <= '\u{135a}') || (c0 >= '\u{1380}' && c0 <= '\u{138f}') || (c0 >= '\u{13a0}' && c0 <= '\u{13f5}') || (c0 >= '\u{13f8}' && c0 <= '\u{13fd}') || (c0 >= '\u{1401}' && c0 <= '\u{166c}') || (c0 >= '\u{166f}' && c0 <= '\u{167f}') || (c0 >= '\u{1681}' && c0 <= '\u{169a}') || (c0 >= '\u{16a0}' && c0 <= '\u{16ea}') || (c0 >= '\u{16f1}' && c0 <= '\u{16f8}') || (c0 >= '\u{1700}' && c0 <= '\u{170c}') || (c0 >= '\u{170e}' && c0 <= '\u{1711}') || (c0 >= '\u{1720}' && c0 <= '\u{1731}') || (c0 >= '\u{1740}' && c0 <= '\u{1751}') || (c0 >= '\u{1760}' && c0 <= '\u{176c}') || (c0 >= '\u{176e}' && c0 <= '\u{1770}') || (c0 >= '\u{1780}' && c0 <= '\u{17b3}') || c0 == '\u{17d7}' || c0 == '\u{17dc}' || (c0 >= '\u{1820}' && c0 <= '\u{1877}') || (c0 >= '\u{1880}' && c0 <= '\u{1884}') || (c0 >= '\u{1887}' && c0 <= '\u{18a8}') || c0 == '\u{18aa}' || (c0 >= '\u{18b0}' && c0 <= '\u{18f5}') || (c0 >= '\u{1900}' && c0 <= '\u{191e}') || (c0 >= '\u{1950}' && c0 <= '\u{196d}') || (c0 >= '\u{1970}' && c0 <= '\u{1974}') || (c0 >= '\u{1980}' && c0 <= '\u{19ab}') || (c0 >= '\u{19b0}' && c0 <= '\u{19c9}') || (c0 >= '\u{1a00}' && c0 <= '\u{1a16}') || (c0 >= '\u{1a20}' && c0 <= '\u{1a54}') || c0 == '\u{1aa7}' || (c0 >= '\u{1b05}' && c0 <= '\u{1b33}') || (c0 >= '\u{1b45}' && c0 <= '\u{1b4b}') || (c0 >= '\u{1b83}' && c0 <= '\u{1ba0}') || c0 == '\u{1bae}' || c0 == '\u{1baf}' || (c0 >= '\u{1bba}' && c0 <= '\u{1be5}') || (c0 >= '\u{1c00}' && c0 <= '\u{1c23}') || (c0 >= '\u{1c4d}' && c0 <= '\u{1c4f}') || (c0 >= '\u{1c5a}' && c0 <= '\u{1c7d}') || (c0 >= '\u{1c80}' && c0 <= '\u{1c88}') || (c0 >= '\u{1ce9}' && c0 <= '\u{1cec}') || (c0 >= '\u{1cee}' && c0 <= '\u{1cf1}') || c0 == '\u{1cf5}' || c0 == '\u{1cf6}' || (c0 >= '\u{1d00}' && c0 <= '\u{1dbf}') || (c0 >= '\u{1e00}' && c0 <= '\u{1f15}') || (c0 >= '\u{1f18}' && c0 <= '\u{1f1d}') || (c0 >= '\u{1f20}' && c0 <= '\u{1f45}') || (c0 >= '\u{1f48}' && c0 <= '\u{1f4d}') || (c0 >= '\u{1f50}' && c0 <= '\u{1f57}') || c0 == '\u{1f59}' || c0 == '\u{1f5b}' || c0 == '\u{1f5d}' || (c0 >= '\u{1f5f}' && c0 <= '\u{1f7d}') || (c0 >= '\u{1f80}' && c0 <= '\u{1fb4}') || (c0 >= '\u{1fb6}' && c0 <= '\u{1fbc}') || c0 == '\u{1fbe}' || (c0 >= '\u{1fc2}' && c0 <= '\u{1fc4}') || (c0 >= '\u{1fc6}' && c0 <= '\u{1fcc}') || (c0 >= '\u{1fd0}' && c0 <= '\u{1fd3}') || (c0 >= '\u{1fd6}' && c0 <= '\u{1fdb}') || (c0 >= '\u{1fe0}' && c0 <= '\u{1fec}') || (c0 >= '\u{1ff2}' && c0 <= '\u{1ff4}') || (c0 >= '\u{1ff6}' && c0 <= '\u{1ffc}') || c0 == '\u{2071}' || c0 == '\u{207f}' || (c0 >= '\u{2090}' && c0 <= '\u{209c}') || c0 == '\u{2102}' || c0 == '\u{2107}' || (c0 >= '\u{210a}' && c0 <= '\u{2113}') || c0 == '\u{2115}' || (c0 >= '\u{2119}' && c0 <= '\u{211d}') || c0 == '\u{2124}' || c0 == '\u{2126}' || c0 == '\u{2128}' || (c0 >= '\u{212a}' && c0 <= '\u{212d}') || (c0 >= '\u{212f}' && c0 <= '\u{2139}') || (c0 >= '\u{213c}' && c0 <= '\u{213f}') || (c0 >= '\u{2145}' && c0 <= '\u{2149}') || c0 == '\u{214e}' || c0 == '\u{2183}' || c0 == '\u{2184}' || (c0 >= '\u{2c00}' && c0 <= '\u{2c2e}') || (c0 >= '\u{2c30}' && c0 <= '\u{2c5e}') || (c0 >= '\u{2c60}' && c0 <= '\u{2ce4}') || (c0 >= '\u{2ceb}' && c0 <= '\u{2cee}') || c0 == '\u{2cf2}' || c0 == '\u{2cf3}' || (c0 >= '\u{2d00}' && c0 <= '\u{2d25}') || c0 == '\u{2d27}' || c0 == '\u{2d2d}' || (c0 >= '\u{2d30}' && c0 <= '\u{2d67}') || c0 == '\u{2d6f}' || (c0 >= '\u{2d80}' && c0 <= '\u{2d96}') || (c0 >= '\u{2da0}' && c0 <= '\u{2da6}') || (c0 >= '\u{2da8}' && c0 <= '\u{2dae}') || (c0 >= '\u{2db0}' && c0 <= '\u{2db6}') || (c0 >= '\u{2db8}' && c0 <= '\u{2dbe}') || (c0 >= '\u{2dc0}' && c0 <= '\u{2dc6}') || (c0 >= '\u{2dc8}' && c0 <= '\u{2dce}') || (c0 >= '\u{2dd0}' && c0 <= '\u{2dd6}') || (c0 >= '\u{2dd8}' && c0 <= '\u{2dde}') || c0 == '\u{2e2f}' || c0 == '\u{3005}' || c0 == '\u{3006}' || (c0 >= '\u{3031}' && c0 <= '\u{3035}') || c0 == '\u{303b}' || c0 == '\u{303c}' || (c0 >= '\u{3041}' && c0 <= '\u{3096}') || (c0 >= '\u{309d}' && c0 <= '\u{309f}') || (c0 >= '\u{30a1}' && c0 <= '\u{30fa}') || (c0 >= '\u{30fc}' && c0 <= '\u{30ff}') || (c0 >= '\u{3105}' && c0 <= '\u{312d}') || (c0 >= '\u{3131}' && c0 <= '\u{318e}') || (c0 >= '\u{31a0}' && c0 <= '\u{31ba}') || (c0 >= '\u{31f0}' && c0 <= '\u{31ff}') || (c0 >= '\u{3400}' && c0 <= '\u{4db5}') || (c0 >= '\u{4e00}' && c0 <= '\u{9fd5}') || (c0 >= '\u{a000}' && c0 <= '\u{a48c}') || (c0 >= '\u{a4d0}' && c0 <= '\u{a4fd}') || (c0 >= '\u{a500}' && c0 <= '\u{a60c}') || (c0 >= '\u{a610}' && c0 <= '\u{a61f}') || c0 == '\u{a62a}' || c0 == '\u{a62b}' || (c0 >= '\u{a640}' && c0 <= '\u{a66e}') || (c0 >= '\u{a67f}' && c0 <= '\u{a69d}') || (c0 >= '\u{a6a0}' && c0 <= '\u{a6e5}') || (c0 >= '\u{a717}' && c0 <= '\u{a71f}') || (c0 >= '\u{a722}' && c0 <= '\u{a788}') || (c0 >= '\u{a78b}' && c0 <= '\u{a7ae}') || (c0 >= '\u{a7b0}' && c0 <= '\u{a7b7}') || (c0 >= '\u{a7f7}' && c0 <= '\u{a801}') || (c0 >= '\u{a803}' && c0 <= '\u{a805}') || (c0 >= '\u{a807}' && c0 <= '\u{a80a}') || (c0 >= '\u{a80c}' && c0 <= '\u{a822}') || (c0 >= '\u{a840}' && c0 <= '\u{a873}') || (c0 >= '\u{a882}' && c0 <= '\u{a8b3}') || (c0 >= '\u{a8f2}' && c0 <= '\u{a8f7}') || c0 == '\u{a8fb}' || c0 == '\u{a8fd}' || (c0 >= '\u{a90a}' && c0 <= '\u{a925}') || (c0 >= '\u{a930}' && c0 <= '\u{a946}') || (c0 >= '\u{a960}' && c0 <= '\u{a97c}') || (c0 >= '\u{a984}' && c0 <= '\u{a9b2}') || c0 == '\u{a9cf}' || (c0 >= '\u{a9e0}' && c0 <= '\u{a9e4}') || (c0 >= '\u{a9e6}' && c0 <= '\u{a9ef}') || (c0 >= '\u{a9fa}' && c0 <= '\u{a9fe}') || (c0 >= '\u{aa00}' && c0 <= '\u{aa28}') || (c0 >= '\u{aa40}' && c0 <= '\u{aa42}') || (c0 >= '\u{aa44}' && c0 <= '\u{aa4b}') || (c0 >= '\u{aa60}' && c0 <= '\u{aa76}') || c0 == '\u{aa7a}' || (c0 >= '\u{aa7e}' && c0 <= '\u{aaaf}') || c0 == '\u{aab1}' || c0 == '\u{aab5}' || c0 == '\u{aab6}' || (c0 >= '\u{aab9}' && c0 <= '\u{aabd}') || c0 == '\u{aac0}' || c0 == '\u{aac2}' || (c0 >= '\u{aadb}' && c0 <= '\u{aadd}') || (c0 >= '\u{aae0}' && c0 <= '\u{aaea}') || (c0 >= '\u{aaf2}' && c0 <= '\u{aaf4}') || (c0 >= '\u{ab01}' && c0 <= '\u{ab06}') || (c0 >= '\u{ab09}' && c0 <= '\u{ab0e}') || (c0 >= '\u{ab11}' && c0 <= '\u{ab16}') || (c0 >= '\u{ab20}' && c0 <= '\u{ab26}') || (c0 >= '\u{ab28}' && c0 <= '\u{ab2e}') || (c0 >= '\u{ab30}' && c0 <= '\u{ab5a}') || (c0 >= '\u{ab5c}' && c0 <= '\u{ab65}') || (c0 >= '\u{ab70}' && c0 <= '\u{abe2}') || (c0 >= '\u{ac00}' && c0 <= '\u{d7a3}') || (c0 >= '\u{d7b0}' && c0 <= '\u{d7c6}') || (c0 >= '\u{d7cb}' && c0 <= '\u{d7fb}') || (c0 >= '\u{f900}' && c0 <= '\u{fa6d}') || (c0 >= '\u{fa70}' && c0 <= '\u{fad9}') || (c0 >= '\u{fb00}' && c0 <= '\u{fb06}') || (c0 >= '\u{fb13}' && c0 <= '\u{fb17}') || c0 == '\u{fb1d}' || (c0 >= '\u{fb1f}' && c0 <= '\u{fb28}') || (c0 >= '\u{fb2a}' && c0 <= '\u{fb36}') || (c0 >= '\u{fb38}' && c0 <= '\u{fb3c}') || c0 == '\u{fb3e}' || c0 == '\u{fb40}' || c0 == '\u{fb41}' || c0 == '\u{fb43}' || c0 == '\u{fb44}' || (c0 >= '\u{fb46}' && c0 <= '\u{fbb1}') || (c0 >= '\u{fbd3}' && c0 <= '\u{fd3d}') || (c0 >= '\u{fd50}' && c0 <= '\u{fd8f}') || (c0 >= '\u{fd92}' && c0 <= '\u{fdc7}') || (c0 >= '\u{fdf0}' && c0 <= '\u{fdfb}') || (c0 >= '\u{fe70}' && c0 <= '\u{fe74}') || (c0 >= '\u{fe76}' && c0 <= '\u{fefc}') || (c0 >= '\u{ff21}' && c0 <= '\u{ff3a}') || (c0 >= '\u{ff41}' && c0 <= '\u{ff5a}') || (c0 >= '\u{ff66}' && c0 <= '\u{ffbe}') || (c0 >= '\u{ffc2}' && c0 <= '\u{ffc7}') || (c0 >= '\u{ffca}' && c0 <= '\u{ffcf}') || (c0 >= '\u{ffd2}' && c0 <= '\u{ffd7}') || (c0 >= '\u{ffda}' && c0 <= '\u{ffdc}')) { self.advance(c0.len_utf8()); } else { return None; }

        Some(())
    }

    /// PEG rule: DecimalNumberChar -> Inline
    fn parse_decimal_number_char(&mut self) -> Option<()> {
        let c0 = self.peek_char()?;
        if ((c0 >= '0' && c0 <= '9') || (c0 >= '\u{660}' && c0 <= '\u{669}') || (c0 >= '\u{6f0}' && c0 <= '\u{6f9}') || (c0 >= '\u{7c0}' && c0 <= '\u{7c9}') || (c0 >= '\u{966}' && c0 <= '\u{96f}') || (c0 >= '\u{9e6}' && c0 <= '\u{9ef}') || (c0 >= '\u{a66}' && c0 <= '\u{a6f}') || (c0 >= '\u{ae6}' && c0 <= '\u{aef}') || (c0 >= '\u{b66}' && c0 <= '\u{b6f}') || (c0 >= '\u{be6}' && c0 <= '\u{bef}') || (c0 >= '\u{c66}' && c0 <= '\u{c6f}') || (c0 >= '\u{ce6}' && c0 <= '\u{cef}') || (c0 >= '\u{d66}' && c0 <= '\u{d6f}') || (c0 >= '\u{de6}' && c0 <= '\u{def}') || (c0 >= '\u{e50}' && c0 <= '\u{e59}') || (c0 >= '\u{ed0}' && c0 <= '\u{ed9}') || (c0 >= '\u{f20}' && c0 <= '\u{f29}') || (c0 >= '\u{1040}' && c0 <= '\u{1049}') || (c0 >= '\u{1090}' && c0 <= '\u{1099}') || (c0 >= '\u{17e0}' && c0 <= '\u{17e9}') || (c0 >= '\u{1810}' && c0 <= '\u{1819}') || (c0 >= '\u{1946}' && c0 <= '\u{194f}') || (c0 >= '\u{19d0}' && c0 <= '\u{19d9}') || (c0 >= '\u{1a80}' && c0 <= '\u{1a89}') || (c0 >= '\u{1a90}' && c0 <= '\u{1a99}') || (c0 >= '\u{1b50}' && c0 <= '\u{1b59}') || (c0 >= '\u{1bb0}' && c0 <= '\u{1bb9}') || (c0 >= '\u{1c40}' && c0 <= '\u{1c49}') || (c0 >= '\u{1c50}' && c0 <= '\u{1c59}') || (c0 >= '\u{a620}' && c0 <= '\u{a629}') || (c0 >= '\u{a8d0}' && c0 <= '\u{a8d9}') || (c0 >= '\u{a900}' && c0 <= '\u{a909}') || (c0 >= '\u{a9d0}' && c0 <= '\u{a9d9}') || (c0 >= '\u{a9f0}' && c0 <= '\u{a9f9}') || (c0 >= '\u{aa50}' && c0 <= '\u{aa59}') || (c0 >= '\u{abf0}' && c0 <= '\u{abf9}') || (c0 >= '\u{ff10}' && c0 <= '\u{ff19}')) { self.advance(c0.len_utf8()); } else { return None; }

        Some(())
    }

    /// PEG rule: EmojiChar -> Inline
    fn parse_emoji_char(&mut self) -> Option<()> {
        let c0 = self.peek_char()?;
        if ((c0 >= '\u{2700}' && c0 <= '\u{27bf}') || c0 == '\u{fe0e}' || c0 == '\u{fe0f}' || (c0 >= '\u{300}' && c0 <= '\u{36f}') || (c0 >= '\u{fe20}' && c0 <= '\u{fe23}') || (c0 >= '\u{20d0}' && c0 <= '\u{20f0}') || c0 == '\u{200d}' || c0 == '\u{3299}' || c0 == '\u{3297}' || c0 == '\u{303d}' || c0 == '\u{3030}' || c0 == '\u{24c2}' || c0 == '\u{203c}' || c0 == '\u{2049}' || (c0 >= '\u{25aa}' && c0 <= '\u{25ab}') || c0 == '\u{25b6}' || c0 == '\u{25c0}' || (c0 >= '\u{25fb}' && c0 <= '\u{25fe}') || c0 == '\u{a9}' || c0 == '\u{ae}' || c0 == '\u{2122}' || c0 == '\u{2139}' || (c0 >= '\u{2600}' && c0 <= '\u{26ff}') || c0 == '\u{2b05}' || c0 == '\u{2b06}' || c0 == '\u{2b07}' || c0 == '\u{2b1b}' || c0 == '\u{2b1c}' || c0 == '\u{2b50}' || c0 == '\u{2b55}' || c0 == '\u{231a}' || c0 == '\u{231b}' || c0 == '\u{2328}' || c0 == '\u{23cf}' || (c0 >= '\u{23e9}' && c0 <= '\u{23f3}') || (c0 >= '\u{23f8}' && c0 <= '\u{23fa}') || c0 == '\u{2935}' || c0 == '\u{2934}' || (c0 >= '\u{2190}' && c0 <= '\u{21ff}')) { self.advance(c0.len_utf8()); } else { return None; }

        Some(())
    }

    /// PEG rule: MarkChar -> Inline
    fn parse_mark_char(&mut self) -> Option<()> {
        let c0 = self.peek_char()?;
        if ((c0 >= '\u{300}' && c0 <= '\u{36f}') || (c0 >= '\u{483}' && c0 <= '\u{489}') || (c0 >= '\u{591}' && c0 <= '\u{5bd}') || c0 == '\u{5bf}' || c0 == '\u{5c1}' || c0 == '\u{5c2}' || c0 == '\u{5c4}' || c0 == '\u{5c5}' || c0 == '\u{5c7}' || (c0 >= '\u{610}' && c0 <= '\u{61a}') || (c0 >= '\u{64b}' && c0 <= '\u{65f}') || c0 == '\u{670}' || (c0 >= '\u{6d6}' && c0 <= '\u{6dc}') || (c0 >= '\u{6df}' && c0 <= '\u{6e4}') || c0 == '\u{6e7}' || c0 == '\u{6e8}' || (c0 >= '\u{6ea}' && c0 <= '\u{6ed}') || c0 == '\u{711}' || (c0 >= '\u{730}' && c0 <= '\u{74a}') || (c0 >= '\u{7a6}' && c0 <= '\u{7b0}') || (c0 >= '\u{7eb}' && c0 <= '\u{7f3}') || (c0 >= '\u{816}' && c0 <= '\u{819}') || (c0 >= '\u{81b}' && c0 <= '\u{823}') || (c0 >= '\u{825}' && c0 <= '\u{827}') || (c0 >= '\u{829}' && c0 <= '\u{82d}') || (c0 >= '\u{859}' && c0 <= '\u{85b}') || (c0 >= '\u{8d4}' && c0 <= '\u{8e1}') || (c0 >= '\u{8e3}' && c0 <= '\u{903}') || (c0 >= '\u{93a}' && c0 <= '\u{93c}') || (c0 >= '\u{93e}' && c0 <= '\u{94f}') || (c0 >= '\u{951}' && c0 <= '\u{957}') || c0 == '\u{962}' || c0 == '\u{963}' || (c0 >= '\u{981}' && c0 <= '\u{983}') || c0 == '\u{9bc}' || (c0 >= '\u{9be}' && c0 <= '\u{9c4}') || c0 == '\u{9c7}' || c0 == '\u{9c8}' || (c0 >= '\u{9cb}' && c0 <= '\u{9cd}') || c0 == '\u{9d7}' || c0 == '\u{9e2}' || c0 == '\u{9e3}' || (c0 >= '\u{a01}' && c0 <= '\u{a03}') || c0 == '\u{a3c}' || (c0 >= '\u{a3e}' && c0 <= '\u{a42}') || c0 == '\u{a47}' || c0 == '\u{a48}' || (c0 >= '\u{a4b}' && c0 <= '\u{a4d}') || c0 == '\u{a51}' || c0 == '\u{a70}' || c0 == '\u{a71}' || c0 == '\u{a75}' || (c0 >= '\u{a81}' && c0 <= '\u{a83}') || c0 == '\u{abc}' || (c0 >= '\u{abe}' && c0 <= '\u{ac5}') || (c0 >= '\u{ac7}' && c0 <= '\u{ac9}') || (c0 >= '\u{acb}' && c0 <= '\u{acd}') || c0 == '\u{ae2}' || c0 == '\u{ae3}' || (c0 >= '\u{b01}' && c0 <= '\u{b03}') || c0 == '\u{b3c}' || (c0 >= '\u{b3e}' && c0 <= '\u{b44}') || c0 == '\u{b47}' || c0 == '\u{b48}' || (c0 >= '\u{b4b}' && c0 <= '\u{b4d}') || c0 == '\u{b56}' || c0 == '\u{b57}' || c0 == '\u{b62}' || c0 == '\u{b63}' || c0 == '\u{b82}' || (c0 >= '\u{bbe}' && c0 <= '\u{bc2}') || (c0 >= '\u{bc6}' && c0 <= '\u{bc8}') || (c0 >= '\u{bca}' && c0 <= '\u{bcd}') || c0 == '\u{bd7}' || (c0 >= '\u{c00}' && c0 <= '\u{c03}') || (c0 >= '\u{c3e}' && c0 <= '\u{c44}') || (c0 >= '\u{c46}' && c0 <= '\u{c48}') || (c0 >= '\u{c4a}' && c0 <= '\u{c4d}') || c0 == '\u{c55}' || c0 == '\u{c56}' || c0 == '\u{c62}' || c0 == '\u{c63}' || (c0 >= '\u{c81}' && c0 <= '\u{c83}') || c0 == '\u{cbc}' || (c0 >= '\u{cbe}' && c0 <= '\u{cc4}') || (c0 >= '\u{cc6}' && c0 <= '\u{cc8}') || (c0 >= '\u{cca}' && c0 <= '\u{ccd}') || c0 == '\u{cd5}' || c0 == '\u{cd6}' || c0 == '\u{ce2}' || c0 == '\u{ce3}' || (c0 >= '\u{d01}' && c0 <= '\u{d03}') || (c0 >= '\u{d3e}' && c0 <= '\u{d44}') || (c0 >= '\u{d46}' && c0 <= '\u{d48}') || (c0 >= '\u{d4a}' && c0 <= '\u{d4d}') || c0 == '\u{d57}' || c0 == '\u{d62}' || c0 == '\u{d63}' || c0 == '\u{d82}' || c0 == '\u{d83}' || c0 == '\u{dca}' || (c0 >= '\u{dcf}' && c0 <= '\u{dd4}') || c0 == '\u{dd6}' || (c0 >= '\u{dd8}' && c0 <= '\u{ddf}') || c0 == '\u{df2}' || c0 == '\u{df3}' || c0 == '\u{e31}' || (c0 >= '\u{e34}' && c0 <= '\u{e3a}') || (c0 >= '\u{e47}' && c0 <= '\u{e4e}') || c0 == '\u{eb1}' || (c0 >= '\u{eb4}' && c0 <= '\u{eb9}') || c0 == '\u{ebb}' || c0 == '\u{ebc}' || (c0 >= '\u{ec8}' && c0 <= '\u{ecd}') || c0 == '\u{f18}' || c0 == '\u{f19}' || c0 == '\u{f35}' || c0 == '\u{f37}' || c0 == '\u{f39}' || c0 == '\u{f3e}' || c0 == '\u{f3f}' || (c0 >= '\u{f71}' && c0 <= '\u{f84}') || c0 == '\u{f86}' || c0 == '\u{f87}' || (c0 >= '\u{f8d}' && c0 <= '\u{f97}') || (c0 >= '\u{f99}' && c0 <= '\u{fbc}') || c0 == '\u{fc6}' || (c0 >= '\u{102b}' && c0 <= '\u{103e}') || (c0 >= '\u{1056}' && c0 <= '\u{1059}') || (c0 >= '\u{105e}' && c0 <= '\u{1060}') || (c0 >= '\u{1062}' && c0 <= '\u{1064}') || (c0 >= '\u{1067}' && c0 <= '\u{106d}') || (c0 >= '\u{1071}' && c0 <= '\u{1074}') || (c0 >= '\u{1082}' && c0 <= '\u{108d}') || c0 == '\u{108f}' || (c0 >= '\u{109a}' && c0 <= '\u{109d}') || (c0 >= '\u{135d}' && c0 <= '\u{135f}') || (c0 >= '\u{1712}' && c0 <= '\u{1714}') || (c0 >= '\u{1732}' && c0 <= '\u{1734}') || c0 == '\u{1752}' || c0 == '\u{1753}' || c0 == '\u{1772}' || c0 == '\u{1773}' || (c0 >= '\u{17b4}' && c0 <= '\u{17d3}') || c0 == '\u{17dd}' || (c0 >= '\u{180b}' && c0 <= '\u{180d}') || c0 == '\u{1885}' || c0 == '\u{1886}' || c0 == '\u{18a9}' || (c0 >= '\u{1920}' && c0 <= '\u{192b}') || (c0 >= '\u{1930}' && c0 <= '\u{193b}') || (c0 >= '\u{1a17}' && c0 <= '\u{1a1b}') || (c0 >= '\u{1a55}' && c0 <= '\u{1a5e}') || (c0 >= '\u{1a60}' && c0 <= '\u{1a7c}') || c0 == '\u{1a7f}' || (c0 >= '\u{1ab0}' && c0 <= '\u{1abe}') || (c0 >= '\u{1b00}' && c0 <= '\u{1b04}') || (c0 >= '\u{1b34}' && c0 <= '\u{1b44}') || (c0 >= '\u{1b6b}' && c0 <= '\u{1b73}') || (c0 >= '\u{1b80}' && c0 <= '\u{1b82}') || (c0 >= '\u{1ba1}' && c0 <= '\u{1bad}') || (c0 >= '\u{1be6}' && c0 <= '\u{1bf3}') || (c0 >= '\u{1c24}' && c0 <= '\u{1c37}') || (c0 >= '\u{1cd0}' && c0 <= '\u{1cd2}') || (c0 >= '\u{1cd4}' && c0 <= '\u{1ce8}') || c0 == '\u{1ced}' || (c0 >= '\u{1cf2}' && c0 <= '\u{1cf4}') || c0 == '\u{1cf8}' || c0 == '\u{1cf9}' || (c0 >= '\u{1dc0}' && c0 <= '\u{1df5}') || (c0 >= '\u{1dfb}' && c0 <= '\u{1dff}') || (c0 >= '\u{20d0}' && c0 <= '\u{20f0}') || (c0 >= '\u{2cef}' && c0 <= '\u{2cf1}') || c0 == '\u{2d7f}' || (c0 >= '\u{2de0}' && c0 <= '\u{2dff}') || (c0 >= '\u{302a}' && c0 <= '\u{302f}') || c0 == '\u{3099}' || c0 == '\u{309a}' || (c0 >= '\u{a66f}' && c0 <= '\u{a672}') || (c0 >= '\u{a674}' && c0 <= '\u{a67d}') || c0 == '\u{a69e}' || c0 == '\u{a69f}' || c0 == '\u{a6f0}' || c0 == '\u{a6f1}' || c0 == '\u{a802}' || c0 == '\u{a806}' || c0 == '\u{a80b}' || (c0 >= '\u{a823}' && c0 <= '\u{a827}') || c0 == '\u{a880}' || c0 == '\u{a881}' || (c0 >= '\u{a8b4}' && c0 <= '\u{a8c5}') || (c0 >= '\u{a8e0}' && c0 <= '\u{a8f1}') || (c0 >= '\u{a926}' && c0 <= '\u{a92d}') || (c0 >= '\u{a947}' && c0 <= '\u{a953}') || (c0 >= '\u{a980}' && c0 <= '\u{a983}') || (c0 >= '\u{a9b3}' && c0 <= '\u{a9c0}') || c0 == '\u{a9e5}' || (c0 >= '\u{aa29}' && c0 <= '\u{aa36}') || c0 == '\u{aa43}' || c0 == '\u{aa4c}' || c0 == '\u{aa4d}' || (c0 >= '\u{aa7b}' && c0 <= '\u{aa7d}') || c0 == '\u{aab0}' || (c0 >= '\u{aab2}' && c0 <= '\u{aab4}') || c0 == '\u{aab7}' || c0 == '\u{aab8}' || c0 == '\u{aabe}' || c0 == '\u{aabf}' || c0 == '\u{aac1}' || (c0 >= '\u{aaeb}' && c0 <= '\u{aaef}') || c0 == '\u{aaf5}' || c0 == '\u{aaf6}' || (c0 >= '\u{abe3}' && c0 <= '\u{abea}') || c0 == '\u{abec}' || c0 == '\u{abed}' || c0 == '\u{fb1e}' || (c0 >= '\u{fe00}' && c0 <= '\u{fe0f}') || (c0 >= '\u{fe20}' && c0 <= '\u{fe2f}')) { self.advance(c0.len_utf8()); } else { return None; }

        Some(())
    }


    // ── AST Helpers ─────────────────────────────────────────────────

    fn plain(text: &str) -> Inline {
        Inline::Plain { value: text.to_string() }
    }

    fn join_emoji(items: Vec<Inline>) -> Vec<Inline> {
        let len = items.len();
        let mut result = Vec::with_capacity(len);
        for i in 0..len {
            match &items[i] {
                Inline::EmojiShortCode { value, short_code } => {
                    let display = match value.as_ref() {
                        Inline::Plain { value: v } => v.as_str(),
                        _ => "",
                    };
                    let is_emoticon = short_code != display;
                    let prev = if i > 0 { Some(&items[i - 1]) } else { None };
                    let next = if i + 1 < len { Some(&items[i + 1]) } else { None };
                    if prev.is_none() && next.is_none() {
                        result.push(items[i].clone());
                        continue;
                    }
                    let non_ws_plain = |o: Option<&Inline>| matches!(o, Some(Inline::Plain { value: v }) if !v.trim().is_empty());
                    let is_emoji = |o: Option<&Inline>| matches!(o, Some(Inline::EmojiShortCode { .. }) | Some(Inline::EmojiUnicode { .. }));
                    if non_ws_plain(prev) || non_ws_plain(next) || is_emoji(prev) || is_emoji(next) {
                        if is_emoticon {
                            result.push(Inline::Plain { value: display.to_string() });
                        } else {
                            result.push(Inline::Plain { value: format!(":{}:", display) });
                        }
                    } else {
                        result.push(items[i].clone());
                    }
                }
                _ => { result.push(items[i].clone()); }
            }
        }
        result
    }

    fn reduce_plain_texts(items: Vec<Inline>) -> Vec<Inline> {
        let items = Self::join_emoji(items);
        let mut result: Vec<Inline> = Vec::new();
        for item in items {
            if let Inline::Plain { value: ref text } = item {
                if let Some(Inline::Plain { value: ref mut prev }) = result.last_mut() {
                    prev.push_str(text);
                    continue;
                }
            }
            result.push(item);
        }
        result
    }

    fn text_from(&self, start: usize) -> &'a str {
        &self.input[start..self.pos]
    }

    // ── Tree builder ──────────────────────────────────────────────────

    fn build_tree(&self) -> Vec<Node> {
        let mut pos = 0;
        let mut nodes = Vec::new();
        while pos < self.events.len() {
            match &self.events[pos] {
                GreenEvent::Start(sk) => {
                    if *sk == SK::Code {
                        let mut language: Option<String> = None;
                        let mut code_lines = Vec::new();
                        let mut scan = pos + 1;
                        while scan < self.events.len() {
                            match &self.events[scan] {
                                GreenEvent::Finish(fsk) if *fsk == SK::Code => { scan += 1; break; }
                                GreenEvent::DataStr(ref s) if language.is_none() => {
                                    language = Some(s.clone());
                                    scan += 1;
                                }
                                GreenEvent::LeafStr(ref lsk, s, e) if *lsk == SK::CodeLine => {
                                    code_lines.push(CodeLine {
                                        value: Box::new(Self::plain(&self.input[*s..*e])),
                                    });
                                    scan += 1;
                                }
                                _ => { scan += 1; }
                            }
                        }
                        if language.is_none() && !code_lines.is_empty() {
                            language = Some("none".to_string());
                        }
                        nodes.push(Node::Code { value: code_lines, language });
                        pos = scan;
                        continue;
                    }
                    let (inlines, next) = self.collect_inlines(pos + 1, *sk);
                    let node = match sk {
                        SK::Paragraph => Node::Paragraph { value: Self::reduce_plain_texts(inlines) },
                        SK::BigEmoji => Node::BigEmoji { value: inlines },
                        SK::Heading => {
                            let mut level = 1u8;
                            if let Some(GreenEvent::DataU8(l)) = self.events.get(pos + 1) {
                                level = *l;
                            }
                            Node::Heading { value: Self::reduce_plain_texts(inlines), level }
                        },
                        SK::Code => unreachable!(),
                        SK::OrderedList => {
                            let items = self.collect_list_items(pos + 1, SK::OrderedList, true);
                            Node::OrderedList { value: items }
                        },
                        SK::UnorderedList => {
                            let items = self.collect_list_items(pos + 1, SK::UnorderedList, false);
                            Node::UnorderedList { value: items }
                        },
                        SK::Tasks => Node::Tasks { value: vec![] },
                        SK::Quote => Node::Quote { value: vec![Node::Paragraph { value: inlines }] },
                        SK::SpoilerBlock => Node::SpoilerBlock { value: vec![Node::Paragraph { value: inlines }] },
                        _ => Node::Paragraph { value: inlines },
                    };
                    nodes.push(node);
                    pos = next;
                }
                GreenEvent::LeafLineBreak => {
                    nodes.push(Node::LineBreak);
                    pos += 1;
                }
                GreenEvent::LeafHorizontalRule(start, end) => {
                    nodes.push(Node::HorizontalRule { fallback: Some((*start, *end)) });
                    pos += 1;
                }
                GreenEvent::LeafText(s, e) => {
                    nodes.push(Node::Paragraph {
                        value: vec![Inline::Plain { value: self.input[*s..*e].to_string() }],
                    });
                    pos += 1;
                }
                GreenEvent::LeafEmoji(..) | GreenEvent::LeafEmojiStatic(..) | GreenEvent::LeafUnicodeEmoji(..) => {
                    let mut emoji_values = Vec::new();
                    while pos < self.events.len() {
                        match &self.events[pos] {
                            GreenEvent::LeafEmoji(ref value, ref short_code) => {
                                emoji_values.push(Inline::EmojiShortCode {
                                    value: Box::new(Self::plain(value)),
                                    short_code: short_code.clone(),
                                });
                                pos += 1;
                            }
                            GreenEvent::LeafEmojiStatic(s, e, short_code) => {
                                emoji_values.push(Inline::EmojiShortCode {
                                    value: Box::new(Self::plain(&self.input[*s..*e])),
                                    short_code: short_code.to_string(),
                                });
                                pos += 1;
                            }
                            GreenEvent::LeafUnicodeEmoji(s, e) => {
                                emoji_values.push(Inline::EmojiUnicode { value: (), unicode: self.input[*s..*e].to_string() });
                                pos += 1;
                            }
                            GreenEvent::LeafText(s, e) => {
                                let text = &self.input[*s..*e];
                                if text.trim().is_empty() {
                                    pos += 1;
                                } else {
                                    break;
                                }
                            }
                            _ => break,
                        }
                    }
                    nodes.push(Node::BigEmoji { value: emoji_values });
                }
                _ => { pos += 1; }
            }
        }
        if nodes.is_empty() {
            vec![Node::Paragraph { value: vec![Inline::Plain { value: String::new() }] }]
        } else {
            nodes
        }
    }

    fn collect_list_items(&self, start: usize, parent: SK, ordered: bool) -> Vec<ListItem> {
        let mut items = Vec::new();
        let mut pos = start;
        while pos < self.events.len() {
            match &self.events[pos] {
                GreenEvent::Finish(sk) if *sk == parent => break,
                GreenEvent::Start(sk) if *sk == SK::ListItem => {
                    let mut number: Option<usize> = None;
                    let mut scan = pos + 1;
                    if ordered {
                        if let Some(GreenEvent::DataStr(ref s)) = self.events.get(scan) {
                            number = s.parse::<usize>().ok();
                            scan += 1;
                        }
                    }
                    let content_start = scan;
                    let (inlines, next) = self.collect_inlines(scan, SK::ListItem);
                    let nested = self.collect_and_nest_lines(content_start, next.saturating_sub(1));
                    items.push(ListItem {
                        value: Self::reduce_plain_texts(inlines),
                        number,
                        nested: if nested.is_empty() { None } else { Some(nested) },
                    });
                    pos = next;
                }
                _ => { pos += 1; }
            }
        }
        items
    }

    fn collect_and_nest_lines(&self, start: usize, end: usize) -> Vec<NestedList> {
        let mut lines: Vec<(usize, String, Vec<Inline>, Option<usize>)> = Vec::new();
        let mut pos = start;
        while pos < end {
            match &self.events[pos] {
                GreenEvent::Start(sk) if *sk == SK::NestedListLine => {
                    pos += 1;
                    let indent_width = match self.events.get(pos) {
                        Some(GreenEvent::DataStr(ref s)) => { pos += 1; s.parse::<usize>().unwrap_or(0) }
                        _ => 0,
                    };
                    let marker = match self.events.get(pos) {
                        Some(GreenEvent::DataStr(ref s)) => { pos += 1; s.clone() }
                        _ => { pos += 1; String::new() },
                    };
                    let number = if marker == "ordered" {
                        match self.events.get(pos) {
                            Some(GreenEvent::DataStr(ref s)) => { pos += 1; s.parse::<usize>().ok() }
                            _ => None,
                        }
                    } else {
                        None
                    };
                    let (inlines, finish_pos) = self.collect_inlines(pos, SK::NestedListLine);
                    lines.push((indent_width, marker, Self::reduce_plain_texts(inlines), number));
                    pos = finish_pos;
                }
                _ => { pos += 1; }
            }
        }
        if lines.is_empty() { return Vec::new(); }
        Self::apply_nested_lists(&lines)
    }

    fn apply_nested_lists(lines: &[(usize, String, Vec<Inline>, Option<usize>)]) -> Vec<NestedList> {
        let mut result: Vec<NestedList> = Vec::new();
        let mut i = 0;
        while i < lines.len() {
            let first_width = lines[i].0;
            let first_marker = lines[i].1.clone();
            let mut items: Vec<ListItem> = Vec::new();

            while i < lines.len() && lines[i].1 == first_marker && lines[i].0 <= first_width {
                let item_width = lines[i].0;
                let inlines = lines[i].2.clone();
                let number = lines[i].3;
                i += 1;
                let start = i;
                while i < lines.len() && lines[i].0 > item_width {
                    i += 1;
                }
                let nested = if start < i {
                    let n = Self::apply_nested_lists(&lines[start..i]);
                    if n.is_empty() { None } else { Some(n) }
                } else {
                    None
                };
                items.push(ListItem { value: inlines, number, nested });
            }

            let list = if first_marker == "ordered" {
                NestedList::Ordered(Node::OrderedList { value: items })
            } else {
                NestedList::Unordered(Node::UnorderedList { value: items })
            };
            result.push(list);
        }
        result
    }

    fn collect_inlines(&self, start: usize, parent: SK) -> (Vec<Inline>, usize) {
        let mut inlines: Vec<Inline> = Vec::new();
        let mut data_str: Option<String> = None;
        let mut pos = start;
        while pos < self.events.len() {
            match &self.events[pos] {
                GreenEvent::Finish(sk) if *sk == parent => {
                    return (inlines, pos + 1);
                }
                GreenEvent::Start(sk) => {
                    if *sk == SK::NestedListLine {
                        let mut skip = pos + 1;
                        while skip < self.events.len() {
                            if matches!(&self.events[skip], GreenEvent::Finish(fsk) if *fsk == SK::NestedListLine) {
                                skip += 1;
                                break;
                            }
                            skip += 1;
                        }
                        pos = skip;
                        continue;
                    }
                    if *sk == SK::Timestamp {
                        let mut timestamp = String::new();
                        let mut format = String::from("t");
                        let mut fb_start = 0usize;
                        let mut fb_end = 0usize;
                        let mut scan = pos + 1;
                        while scan < self.events.len() {
                            match &self.events[scan] {
                                GreenEvent::Finish(fsk) if *fsk == SK::Timestamp => { scan += 1; break; }
                                GreenEvent::DataStr(ref s) => {
                                    if timestamp.is_empty() { timestamp = s.clone(); }
                                    else { format = s.clone(); }
                                    scan += 1;
                                }
                                GreenEvent::LeafText(s, e) => {
                                    fb_start = *s;
                                    fb_end = *e;
                                    scan += 1;
                                }
                                _ => { scan += 1; }
                            }
                        }
                        inlines.push(Inline::Timestamp {
                            value: TimestampValue { timestamp, format },
                            fallback: Some((fb_start, fb_end)),
                        });
                        pos = scan;
                        continue;
                    }
                    let (children, next) = self.collect_inlines(pos + 1, *sk);
                    let children = Self::reduce_plain_texts(children);
                    let inline = match sk {
                        SK::Bold => Inline::Bold { value: children },
                        SK::Italic => Inline::Italic { value: children },
                        SK::Strike => Inline::Strike { value: children },
                        SK::Spoiler => Inline::Spoiler { value: children },
                        SK::Link => {
                            // DataStr before Finish(Link) carries the href
                            let mut href = String::new();
                            let mut scan = next.saturating_sub(2);
                            while scan > pos {
                                if let GreenEvent::DataStr(ref s) = self.events[scan] {
                                    href = s.clone();
                                    break;
                                }
                                scan -= 1;
                            }
                            let label = if children.is_empty() && !href.is_empty() {
                                vec![Inline::Plain { value: href.clone() }]
                            } else {
                                children
                            };
                            Inline::Link { value: LinkValue {
                                src: Box::new(Self::plain(&href)),
                                label,
                            }}
                        },
                        SK::Image => {
                            let mut href = String::new();
                            let mut scan = next.saturating_sub(2);
                            while scan > pos {
                                if let GreenEvent::DataStr(ref s) = self.events[scan] {
                                    href = s.clone();
                                    break;
                                }
                                scan -= 1;
                            }
                            let label_text = match children.into_iter().next() {
                                Some(Inline::Plain { value }) if !value.is_empty() => value,
                                _ => href.clone(),
                            };
                            Inline::Image { value: ImageValue {
                                src: Box::new(Self::plain(&href)),
                                label: Box::new(Self::plain(&label_text)),
                            }}
                        },
                        SK::Paragraph | SK::BigEmoji => {
                            inlines.extend(children);
                            pos = next;
                            continue;
                        }
                        _ => {
                            inlines.extend(children);
                            pos = next;
                            continue;
                        }
                    };
                    inlines.push(inline);
                    pos = next;
                }
                GreenEvent::DataStr(ref s) => {
                    data_str = Some(s.clone());
                    pos += 1;
                }
                GreenEvent::LeafText(s, e) => {
                    inlines.push(Inline::Plain { value: self.input[*s..*e].to_string() });
                    pos += 1;
                }
                GreenEvent::LeafStr(sk, s, e) => {
                    let text = &self.input[*s..*e];
                    let inline = match sk {
                        SK::InlineCode => Inline::InlineCode { value: Box::new(Self::plain(text)) },
                        SK::MentionUser => Inline::MentionUser { value: Box::new(Self::plain(text)) },
                        SK::MentionChannel => Inline::MentionChannel { value: Box::new(Self::plain(text)) },
                        SK::InlineKatex => Inline::InlineKatex { value: text.to_string() },
                        _ => Inline::Plain { value: text.to_string() },
                    };
                    inlines.push(inline);
                    pos += 1;
                }
                GreenEvent::LeafEmoji(ref value, ref short_code) => {
                    inlines.push(Inline::EmojiShortCode {
                        value: Box::new(Self::plain(value)),
                        short_code: short_code.clone(),
                    });
                    pos += 1;
                }
                GreenEvent::LeafEmojiStatic(s, e, short_code) => {
                    inlines.push(Inline::EmojiShortCode {
                        value: Box::new(Self::plain(&self.input[*s..*e])),
                        short_code: short_code.to_string(),
                    });
                    pos += 1;
                }
                GreenEvent::LeafUnicodeEmoji(s, e) => {
                    inlines.push(Inline::EmojiUnicode { value: (), unicode: self.input[*s..*e].to_string() });
                    pos += 1;
                }
                GreenEvent::Finish(_) => {
                    return (inlines, pos + 1);
                }
                _ => { pos += 1; }
            }
        }
        (inlines, pos)
    }

    // ── Public API ───────────────────────────────────────────────────

    pub fn matches(input: &str, config: ParserConfig) -> bool {
        let mut parser = Parser::new(input, config);
        parser.parse_start().is_some()
    }

    pub fn debug_events(input: &'a str, config: ParserConfig) -> Vec<String> {
        let mut parser = Parser::new(input, config);
        parser.parse_start();
        parser.events.iter().map(|e| format!("{:?}", e)).collect()
    }

    pub fn parse(input: &'a str, config: ParserConfig) -> Vec<Node> {
        let mut parser = Parser::new(input, config);
        if parser.parse_start().is_none() {
            return vec![Node::Paragraph { value: vec![Self::plain(input)] }];
        }
        parser.build_tree()
    }

    // ── Flat buffer serialization (zero-copy) ────────────────────────
    //
    // Buffer layout (little-endian):
    //   [0..4]  event_count: u32
    //   [4..8]  string_table_offset: u32
    //   [8..N]  event records (variable size)
    //   [N..]   string table (raw UTF-8, referenced by offset+length)
    //
    // Event tags:
    //   1  Start(sk:u8)                                    2 bytes
    //   2  Finish(sk:u8)                                   2 bytes
    //   3  LeafText(start:u32, end:u32)                    9 bytes
    //   4  LeafStr(sk:u8, start:u32, end:u32)             10 bytes
    //   5  LeafEmoji(off1:u32, len1:u16, off2:u32, len2:u16)  13 bytes
    //   6  LeafUnicodeEmoji(off:u32, len:u16)              7 bytes
    //   7  LeafLineBreak                                   1 byte
    //   8  LeafHorizontalRule                              1 byte
    //   9  DataStr(off:u32, len:u16)                       7 bytes
    //  10  DataU8(value:u8)                                2 bytes

    pub fn parse_flat(input: &'a str, config: ParserConfig) -> Vec<u8> {
        let mut parser = Parser::new(input, config);
        if parser.parse_start().is_none() {
            let mut buf = Vec::with_capacity(32);
            buf.extend_from_slice(&3u32.to_le_bytes());
            buf.extend_from_slice(&0u32.to_le_bytes());
            buf.push(1); buf.push(SK::Paragraph as u8);
            buf.push(3);
            buf.extend_from_slice(&0u32.to_le_bytes());
            buf.extend_from_slice(&(input.len() as u32).to_le_bytes());
            buf.push(2); buf.push(SK::Paragraph as u8);
            let st_off = buf.len() as u32;
            buf[4..8].copy_from_slice(&st_off.to_le_bytes());
            return buf;
        }
        parser.serialize_flat()
    }

    fn serialize_flat(&self) -> Vec<u8> {
        let mut buf = Vec::with_capacity(self.events.len() * 6 + 16);
        let mut strings: Vec<u8> = Vec::new();

        buf.extend_from_slice(&(self.events.len() as u32).to_le_bytes());
        buf.extend_from_slice(&0u32.to_le_bytes());

        for event in &self.events {
            match event {
                GreenEvent::Start(sk) => {
                    buf.push(1);
                    buf.push(*sk as u8);
                }
                GreenEvent::Finish(sk) => {
                    buf.push(2);
                    buf.push(*sk as u8);
                }
                GreenEvent::LeafText(s, e) => {
                    buf.push(3);
                    buf.extend_from_slice(&(*s as u32).to_le_bytes());
                    buf.extend_from_slice(&(*e as u32).to_le_bytes());
                }
                GreenEvent::LeafStr(sk, s, e) => {
                    buf.push(4);
                    buf.push(*sk as u8);
                    buf.extend_from_slice(&(*s as u32).to_le_bytes());
                    buf.extend_from_slice(&(*e as u32).to_le_bytes());
                }
                GreenEvent::LeafEmoji(value, shortcode) => {
                    buf.push(5);
                    let off1 = strings.len() as u32;
                    let b1 = value.as_bytes();
                    strings.extend_from_slice(b1);
                    buf.extend_from_slice(&off1.to_le_bytes());
                    buf.extend_from_slice(&(b1.len() as u16).to_le_bytes());
                    let off2 = strings.len() as u32;
                    let b2 = shortcode.as_bytes();
                    strings.extend_from_slice(b2);
                    buf.extend_from_slice(&off2.to_le_bytes());
                    buf.extend_from_slice(&(b2.len() as u16).to_le_bytes());
                }
                GreenEvent::LeafEmojiStatic(s, e, shortcode) => {
                    buf.push(5);
                    let off1 = strings.len() as u32;
                    let b1 = self.input[*s..*e].as_bytes();
                    strings.extend_from_slice(b1);
                    buf.extend_from_slice(&off1.to_le_bytes());
                    buf.extend_from_slice(&(b1.len() as u16).to_le_bytes());
                    let off2 = strings.len() as u32;
                    let b2 = shortcode.as_bytes();
                    strings.extend_from_slice(b2);
                    buf.extend_from_slice(&off2.to_le_bytes());
                    buf.extend_from_slice(&(b2.len() as u16).to_le_bytes());
                }
                GreenEvent::LeafUnicodeEmoji(s, e) => {
                    buf.push(6);
                    let off = strings.len() as u32;
                    let b = self.input[*s..*e].as_bytes();
                    strings.extend_from_slice(b);
                    buf.extend_from_slice(&off.to_le_bytes());
                    buf.extend_from_slice(&(b.len() as u16).to_le_bytes());
                }
                GreenEvent::LeafLineBreak => buf.push(7),
                GreenEvent::LeafHorizontalRule(s, e) => {
                    buf.push(8);
                    buf.extend_from_slice(&(*s as u32).to_le_bytes());
                    buf.extend_from_slice(&(*e as u32).to_le_bytes());
                }
                GreenEvent::DataStr(s) => {
                    buf.push(9);
                    let off = strings.len() as u32;
                    let b = s.as_bytes();
                    strings.extend_from_slice(b);
                    buf.extend_from_slice(&off.to_le_bytes());
                    buf.extend_from_slice(&(b.len() as u16).to_le_bytes());
                }
                GreenEvent::DataU8(v) => {
                    buf.push(10);
                    buf.push(*v);
                }
            }
        }

        let st_off = buf.len() as u32;
        buf[4..8].copy_from_slice(&st_off.to_le_bytes());
        buf.extend_from_slice(&strings);
        buf
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_plain_text() {
        assert!(Parser::matches("hello world", ParserConfig::default()));
    }

    #[test]
    fn test_bold() {
        assert!(Parser::matches("*bold*", ParserConfig::default()));
    }

    #[test]
    fn test_empty() {
        let result = Parser::parse("", ParserConfig::default());
        assert_eq!(result.len(), 1);
    }

    #[test]
    fn test_ast_serialization() {
        // Verify serde serialization produces correct JSON structure
        let node = Node::Paragraph {
            value: vec![
                Inline::Plain { value: "hello ".to_string() },
                Inline::Bold { value: vec![Inline::Plain { value: "world".to_string() }] },
            ],
        };
        let json = serde_json::to_string(&node).unwrap();
        assert!(json.contains(r#""type":"PARAGRAPH""#));
        assert!(json.contains(r#""type":"BOLD""#));
        assert!(json.contains(r#""type":"PLAIN_TEXT""#));
    }

    #[test]
    fn test_emoji_serialization() {
        let unicode = Inline::EmojiUnicode { value: (), unicode: "😀".to_string() };
        let json = serde_json::to_string(&unicode).unwrap();
        assert!(json.contains(r#""type":"EMOJI""#));
        assert!(json.contains(r#""unicode":"😀""#));

        let shortcode = Inline::EmojiShortCode {
            value: Box::new(Inline::Plain { value: "smile".to_string() }),
            short_code: "smile".to_string(),
        };
        let json = serde_json::to_string(&shortcode).unwrap();
        assert!(json.contains(r#""type":"EMOJI""#));
        assert!(json.contains(r#""shortCode":"smile""#));
    }

    #[test]
    fn test_parse_plain() {
        let nodes = Parser::parse("hello world", ParserConfig::default());
        let json = serde_json::to_string(&nodes).unwrap();
        assert!(json.contains(r#""type":"PARAGRAPH""#), "json: {}", json);
    }

    #[test]
    fn test_parse_bold() {
        let nodes = Parser::parse("*bold*", ParserConfig::default());
        let json = serde_json::to_string(&nodes).unwrap();
        assert!(json.contains(r#""type":"BOLD""#) || json.contains(r#""type":"PARAGRAPH""#),
                "json: {}", json);
    }

    #[test]
    fn test_parse_empty() {
        let nodes = Parser::parse("", ParserConfig::default());
        assert!(!nodes.is_empty());
    }

    /// Expected ASTs are the output of `@rocket.chat/message-parser` (Peggy) for the same input.
    fn assert_same_ast_as_js(cases: &[(&str, &str)]) {
        let failures: Vec<String> = cases
            .iter()
            .filter_map(|(input, expected)| {
                let actual = serde_json::to_value(Parser::parse(input, ParserConfig::default())).unwrap();
                let expected: serde_json::Value = serde_json::from_str(expected).unwrap();
                (actual != expected).then(|| format!("input {:?}\n  expected {}\n  actual   {}", input, expected, actual))
            })
            .collect();
        assert!(failures.is_empty(), "{} case(s) differ from the JS parser:\n{}", failures.len(), failures.join("\n"));
    }

    #[test]
    fn js_parity_hostname_labels_ending_in_underscore_or_hyphen() {
        assert_same_ast_as_js(&[
            ("my-.com", r#"[{"type":"PARAGRAPH","value":[{"type":"PLAIN_TEXT","value":"my-.com"}]}]"#),
            ("https://my-.com", r#"[{"type":"PARAGRAPH","value":[{"type":"PLAIN_TEXT","value":"https://my-.com"}]}]"#),
            ("my_.com", r#"[{"type":"PARAGRAPH","value":[{"type":"PLAIN_TEXT","value":"my_.com"}]}]"#),
            ("x my_.com y", r#"[{"type":"PARAGRAPH","value":[{"type":"PLAIN_TEXT","value":"x my_.com y"}]}]"#),
            ("sub_.rocket.chat/path", r#"[{"type":"PARAGRAPH","value":[{"type":"PLAIN_TEXT","value":"sub_.rocket.chat/path"}]}]"#),
            ("user@my-.com", r#"[{"type":"PARAGRAPH","value":[{"type":"PLAIN_TEXT","value":"user@my-.com"}]}]"#),
        ]);
    }

    #[test]
    fn js_parity_email_local_part() {
        assert_same_ast_as_js(&[
            ("user+tag@example.com", r#"[{"type":"PARAGRAPH","value":[{"type":"LINK","value":{"src":{"type":"PLAIN_TEXT","value":"mailto:user+tag@example.com"},"label":[{"type":"PLAIN_TEXT","value":"user+tag@example.com"}]}}]}]"#),
            ("first.last@example.com", r#"[{"type":"PARAGRAPH","value":[{"type":"LINK","value":{"src":{"type":"PLAIN_TEXT","value":"mailto:first.last@example.com"},"label":[{"type":"PLAIN_TEXT","value":"first.last@example.com"}]}}]}]"#),
            ("+user@example.com", r#"[{"type":"PARAGRAPH","value":[{"type":"PLAIN_TEXT","value":"+user@example.com"}]}]"#),
            ("a..b@example.com", r#"[{"type":"PARAGRAPH","value":[{"type":"PLAIN_TEXT","value":"a..b@example.com"}]}]"#),
            ("a.@example.com", r#"[{"type":"PARAGRAPH","value":[{"type":"PLAIN_TEXT","value":"a.@example.com"}]}]"#),
        ]);
    }

    // #44302 / #44454
    #[test]
    fn js_parity_44302_reported_cases() {
        assert_same_ast_as_js(&[
            ("my_file.com", r#"[{"type":"PARAGRAPH","value":[{"type":"LINK","value":{"src":{"type":"PLAIN_TEXT","value":"//my_file.com"},"label":[{"type":"PLAIN_TEXT","value":"my_file.com"}]}}]}]"#),
            ("user_name.github.io", r#"[{"type":"PARAGRAPH","value":[{"type":"LINK","value":{"src":{"type":"PLAIN_TEXT","value":"//user_name.github.io"},"label":[{"type":"PLAIN_TEXT","value":"user_name.github.io"}]}}]}]"#),
            ("visit sub_domain.rocket.chat", r#"[{"type":"PARAGRAPH","value":[{"type":"PLAIN_TEXT","value":"visit "},{"type":"LINK","value":{"src":{"type":"PLAIN_TEXT","value":"//sub_domain.rocket.chat"},"label":[{"type":"PLAIN_TEXT","value":"sub_domain.rocket.chat"}]}}]}]"#),
            ("see über.de now", r#"[{"type":"PARAGRAPH","value":[{"type":"PLAIN_TEXT","value":"see "},{"type":"LINK","value":{"src":{"type":"PLAIN_TEXT","value":"//über.de"},"label":[{"type":"PLAIN_TEXT","value":"über.de"}]}},{"type":"PLAIN_TEXT","value":" now"}]}]"#),
            ("日本.jp", r#"[{"type":"PARAGRAPH","value":[{"type":"LINK","value":{"src":{"type":"PLAIN_TEXT","value":"//日本.jp"},"label":[{"type":"PLAIN_TEXT","value":"日本.jp"}]}}]}]"#),
            ("__ __", r#"[{"type":"PARAGRAPH","value":[{"type":"PLAIN_TEXT","value":"__ __"}]}]"#),
            ("<#general>", r#"[{"type":"PARAGRAPH","value":[{"type":"PLAIN_TEXT","value":"<#general>"}]}]"#),
            ("!#general", r#"[{"type":"PARAGRAPH","value":[{"type":"PLAIN_TEXT","value":"!#general"}]}]"#),
            ("☀user@example.com", r#"[{"type":"PARAGRAPH","value":[{"type":"LINK","value":{"src":{"type":"PLAIN_TEXT","value":"mailto:☀user@example.com"},"label":[{"type":"PLAIN_TEXT","value":"☀user@example.com"}]}}]}]"#),
        ]);
    }

    #[test]
    fn js_parity_44302_non_regressions() {
        assert_same_ast_as_js(&[
            ("☀#general", r#"[{"type":"PARAGRAPH","value":[{"type":"EMOJI","unicode":"☀"},{"type":"MENTION_CHANNEL","value":{"type":"PLAIN_TEXT","value":"general"}}]}]"#),
            ("“example.com/path”", r#"[{"type":"PARAGRAPH","value":[{"type":"PLAIN_TEXT","value":"“example.com/path”"}]}]"#),
            ("😀example.com", r#"[{"type":"PARAGRAPH","value":[{"type":"EMOJI","unicode":"😀"},{"type":"LINK","value":{"src":{"type":"PLAIN_TEXT","value":"//example.com"},"label":[{"type":"PLAIN_TEXT","value":"example.com"}]}}]}]"#),
        ]);
    }

    #[test]
    fn js_parity_autolinked_hosts() {
        assert_same_ast_as_js(&[
            ("my__file.com", r#"[{"type":"PARAGRAPH","value":[{"type":"LINK","value":{"src":{"type":"PLAIN_TEXT","value":"//my__file.com"},"label":[{"type":"PLAIN_TEXT","value":"my__file.com"}]}}]}]"#),
            ("a_b_c.example.com", r#"[{"type":"PARAGRAPH","value":[{"type":"LINK","value":{"src":{"type":"PLAIN_TEXT","value":"//a_b_c.example.com"},"label":[{"type":"PLAIN_TEXT","value":"a_b_c.example.com"}]}}]}]"#),
            ("my_file.com/path_with_underscore", r#"[{"type":"PARAGRAPH","value":[{"type":"LINK","value":{"src":{"type":"PLAIN_TEXT","value":"//my_file.com/path_with_underscore"},"label":[{"type":"PLAIN_TEXT","value":"my_file.com/path_with_underscore"}]}}]}]"#),
            ("x my_file.com y", r#"[{"type":"PARAGRAPH","value":[{"type":"PLAIN_TEXT","value":"x "},{"type":"LINK","value":{"src":{"type":"PLAIN_TEXT","value":"//my_file.com"},"label":[{"type":"PLAIN_TEXT","value":"my_file.com"}]}},{"type":"PLAIN_TEXT","value":" y"}]}]"#),
            ("_my_file.com", r#"[{"type":"PARAGRAPH","value":[{"type":"PLAIN_TEXT","value":"_my_file.com"}]}]"#),
            ("https://my_file.com", r#"[{"type":"PARAGRAPH","value":[{"type":"LINK","value":{"src":{"type":"PLAIN_TEXT","value":"https://my_file.com"},"label":[{"type":"PLAIN_TEXT","value":"https://my_file.com"}]}}]}]"#),
            ("(über.de)", r#"[{"type":"PARAGRAPH","value":[{"type":"PLAIN_TEXT","value":"("},{"type":"LINK","value":{"src":{"type":"PLAIN_TEXT","value":"//über.de"},"label":[{"type":"PLAIN_TEXT","value":"über.de"}]}},{"type":"PLAIN_TEXT","value":")"}]}]"#),
            ("see über.de, ok", r#"[{"type":"PARAGRAPH","value":[{"type":"PLAIN_TEXT","value":"see "},{"type":"LINK","value":{"src":{"type":"PLAIN_TEXT","value":"//über.de"},"label":[{"type":"PLAIN_TEXT","value":"über.de"}]}},{"type":"PLAIN_TEXT","value":", ok"}]}]"#),
            ("münchen.de/straße", r#"[{"type":"PARAGRAPH","value":[{"type":"LINK","value":{"src":{"type":"PLAIN_TEXT","value":"//münchen.de/straße"},"label":[{"type":"PLAIN_TEXT","value":"münchen.de/straße"}]}}]}]"#),
            ("пример.com", r#"[{"type":"PARAGRAPH","value":[{"type":"LINK","value":{"src":{"type":"PLAIN_TEXT","value":"//пример.com"},"label":[{"type":"PLAIN_TEXT","value":"пример.com"}]}}]}]"#),
            ("مثال.com", r#"[{"type":"PARAGRAPH","value":[{"type":"LINK","value":{"src":{"type":"PLAIN_TEXT","value":"//مثال.com"},"label":[{"type":"PLAIN_TEXT","value":"مثال.com"}]}}]}]"#),
            ("例え.jp/パス", r#"[{"type":"PARAGRAPH","value":[{"type":"LINK","value":{"src":{"type":"PLAIN_TEXT","value":"//例え.jp/パス"},"label":[{"type":"PLAIN_TEXT","value":"例え.jp/パス"}]}}]}]"#),
            ("«example.com»", r#"[{"type":"PARAGRAPH","value":[{"type":"PLAIN_TEXT","value":"«example.com»"}]}]"#),
            ("…example.com", r#"[{"type":"PARAGRAPH","value":[{"type":"PLAIN_TEXT","value":"…example.com"}]}]"#),
        ]);
    }

    #[test]
    fn js_parity_autolinked_emails() {
        assert_same_ast_as_js(&[
            ("😀user@example.com", r#"[{"type":"PARAGRAPH","value":[{"type":"LINK","value":{"src":{"type":"PLAIN_TEXT","value":"mailto:😀user@example.com"},"label":[{"type":"PLAIN_TEXT","value":"😀user@example.com"}]}}]}]"#),
            ("↔user@example.com", r#"[{"type":"PARAGRAPH","value":[{"type":"LINK","value":{"src":{"type":"PLAIN_TEXT","value":"mailto:↔user@example.com"},"label":[{"type":"PLAIN_TEXT","value":"↔user@example.com"}]}}]}]"#),
            ("😀 user@example.com", r#"[{"type":"PARAGRAPH","value":[{"type":"EMOJI","unicode":"😀"},{"type":"PLAIN_TEXT","value":" "},{"type":"LINK","value":{"src":{"type":"PLAIN_TEXT","value":"mailto:user@example.com"},"label":[{"type":"PLAIN_TEXT","value":"user@example.com"}]}}]}]"#),
            ("-user@example.com", r#"[{"type":"PARAGRAPH","value":[{"type":"PLAIN_TEXT","value":"-user@example.com"}]}]"#),
            ("!user@example.com", r#"[{"type":"PARAGRAPH","value":[{"type":"PLAIN_TEXT","value":"!"},{"type":"LINK","value":{"src":{"type":"PLAIN_TEXT","value":"mailto:user@example.com"},"label":[{"type":"PLAIN_TEXT","value":"user@example.com"}]}}]}]"#),
        ]);
    }

    #[test]
    fn js_parity_underscore_emphasis() {
        assert_same_ast_as_js(&[
            ("___ ___", r#"[{"type":"PARAGRAPH","value":[{"type":"PLAIN_TEXT","value":"___ ___"}]}]"#),
            ("__  __", r#"[{"type":"PARAGRAPH","value":[{"type":"PLAIN_TEXT","value":"__  __"}]}]"#),
            ("_ _", r#"[{"type":"PARAGRAPH","value":[{"type":"PLAIN_TEXT","value":"_ _"}]}]"#),
            ("__x__", r#"[{"type":"PARAGRAPH","value":[{"type":"ITALIC","value":[{"type":"PLAIN_TEXT","value":"x"}]}]}]"#),
            ("my_var_name", r#"[{"type":"PARAGRAPH","value":[{"type":"PLAIN_TEXT","value":"my_var_name"}]}]"#),
        ]);
    }

    #[test]
    fn js_parity_channel_mentions() {
        assert_same_ast_as_js(&[
            ("#general", r#"[{"type":"PARAGRAPH","value":[{"type":"MENTION_CHANNEL","value":{"type":"PLAIN_TEXT","value":"general"}}]}]"#),
            ("(#general)", r#"[{"type":"PARAGRAPH","value":[{"type":"PLAIN_TEXT","value":"("},{"type":"MENTION_CHANNEL","value":{"type":"PLAIN_TEXT","value":"general"}},{"type":"PLAIN_TEXT","value":")"}]}]"#),
            ("<#general", r#"[{"type":"PARAGRAPH","value":[{"type":"PLAIN_TEXT","value":"<#general"}]}]"#),
            ("a!#general", r#"[{"type":"PARAGRAPH","value":[{"type":"PLAIN_TEXT","value":"a!#general"}]}]"#),
            ("!!#general", r#"[{"type":"PARAGRAPH","value":[{"type":"PLAIN_TEXT","value":"!!#general"}]}]"#),
        ]);
    }

    #[test]
    fn js_parity_mixed_lines() {
        assert_same_ast_as_js(&[
            ("my_file.com __ __ <#general> !#general ☀user@example.com über.de", r#"[{"type":"PARAGRAPH","value":[{"type":"LINK","value":{"src":{"type":"PLAIN_TEXT","value":"//my_file.com"},"label":[{"type":"PLAIN_TEXT","value":"my_file.com"}]}},{"type":"PLAIN_TEXT","value":" __ __ <#general> !#general "},{"type":"LINK","value":{"src":{"type":"PLAIN_TEXT","value":"mailto:☀user@example.com"},"label":[{"type":"PLAIN_TEXT","value":"☀user@example.com"}]}},{"type":"PLAIN_TEXT","value":" "},{"type":"LINK","value":{"src":{"type":"PLAIN_TEXT","value":"//über.de"},"label":[{"type":"PLAIN_TEXT","value":"über.de"}]}}]}]"#),
            ("line1\nmy_file.com", r#"[{"type":"PARAGRAPH","value":[{"type":"PLAIN_TEXT","value":"line1"}]},{"type":"PARAGRAPH","value":[{"type":"LINK","value":{"src":{"type":"PLAIN_TEXT","value":"//my_file.com"},"label":[{"type":"PLAIN_TEXT","value":"my_file.com"}]}}]}]"#),
        ]);
    }

    #[test]
    fn bench_native_speed() {
        let cases = [
            "hello world",
            "**bold text**",
            "*bold too*",
            "_italic text_",
            "__italic too__",
            "~~strikethrough~~",
            "~strike too~",
            "`inline code`",
            ":smile:",
            ":rocket: :thumbsup:",
            "@user",
            "#channel",
            "Visit https://rocket.chat",
            "[Link](https://example.com)",
            "_italic @mention inside_",
            "hello **bold _italic_** world",
            "Plain text with no markup at all",
            "user@example.com",
            "<https://example.com|Example>",
            "**bold :emoji: text**",
            ":smile: :rocket: :thumbsup:",
            "||spoiler text||",
            "a__b__c",
            "word_not_italic_word",
            "test **bold** and _italic_ mix",
            "https://example.com/path?q=1&b=2",
        ];
        let config = ParserConfig::default();
        let n = 50_000u64;

        // Warmup
        for _ in 0..5000 {
            for c in &cases { let _ = Parser::parse(c, config.clone()); }
        }

        // Parse only (build tree + String alloc)
        let t = std::time::Instant::now();
        for _ in 0..n {
            for c in &cases {
                let _ = std::hint::black_box(Parser::parse(c, config.clone()));
            }
        }
        let d_parse = t.elapsed();

        // Parse flat (no tree, no String alloc)
        let t = std::time::Instant::now();
        for _ in 0..n {
            for c in &cases {
                let _ = std::hint::black_box(Parser::parse_flat(c, config.clone()));
            }
        }
        let d_flat = t.elapsed();

        // Serde JSON
        let t = std::time::Instant::now();
        for _ in 0..n {
            for c in &cases {
                let ast = Parser::parse(c, config.clone());
                let _ = std::hint::black_box(serde_json::to_string(&ast));
            }
        }
        let d_serde = t.elapsed();

        let total = n as f64 * cases.len() as f64;
        let parse_ns = d_parse.as_nanos() as f64 / total;
        let flat_ns = d_flat.as_nanos() as f64 / total;
        let serde_ns = d_serde.as_nanos() as f64 / total;

        println!("\n=== Native Rust Speed (no N-API) ===");
        println!("parse (tree+alloc):   {:.1} ns/msg ({:.2} µs)", parse_ns, parse_ns / 1000.0);
        println!("parse_flat (no alloc): {:.1} ns/msg ({:.2} µs)", flat_ns, flat_ns / 1000.0);
        println!("parse+serde:          {:.1} ns/msg ({:.2} µs)", serde_ns, serde_ns / 1000.0);
        println!("flat vs parse:        {:.1}x", parse_ns / flat_ns);
        println!("serde overhead:       {:.1} ns ({:.0}% of parse+serde)", serde_ns - parse_ns, (serde_ns - parse_ns) / serde_ns * 100.0);
    }
}
