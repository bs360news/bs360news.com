document.addEventListener("DOMContentLoaded", function () {

    "use strict";

    const HOME_URL = "https://bs360news.com/";
    const SITE_URL = window.location.origin || HOME_URL.slice(0, -1);

    /* =====================================
       1. DARK / LIGHT THEME (SINGLE HANDLER)
    ===================================== */

    const themeButtons = document.querySelectorAll("#themeToggle, .bs-dark-btn");

    function applyTheme(isDark) {
        document.body.classList.toggle("dark-mode", Boolean(isDark));

        themeButtons.forEach(function (button) {
            button.textContent = isDark ? "☀️ Light" : "🌙 Dark";
            button.setAttribute("aria-pressed", String(Boolean(isDark)));
        });

        try {
            localStorage.setItem("bs360-theme", isDark ? "dark" : "light");
        } catch (error) {
            console.warn("Theme preference could not be saved:", error);
        }
    }

    let savedTheme = "light";
    try {
        savedTheme = localStorage.getItem("bs360-theme") || "light";
    } catch (error) {
        savedTheme = "light";
    }

    applyTheme(savedTheme === "dark");

    themeButtons.forEach(function (button) {
        button.addEventListener("click", function () {
            const isDark = !document.body.classList.contains("dark-mode");
            applyTheme(isDark);
        });
    });

    /* =====================================
       2. COMMON HELPERS & URL NORMALIZATION
    ===================================== */

    function cleanText(text) {
        return String(text || "").replace(/\s+/g, " ").trim();
    }

    function escapeHTML(text) {
        return String(text || "").replace(/[&<>"']/g, function (char) {
            return {
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            }[char];
        });
    }

    function normalizeArticleUrl(rawUrl) {
        if (!rawUrl) return "";

        const trimmed = String(rawUrl).trim();
        if (!trimmed || trimmed.startsWith("#") || /^javascript:/i.test(trimmed)) {
            return "";
        }

        try {
            const base = SITE_URL.endsWith("/") ? SITE_URL : SITE_URL + "/";
            const parsed = new URL(trimmed, base);

            if (parsed.origin !== SITE_URL) {
                return parsed.href;
            }

            let pathname = parsed.pathname
                .replace(/^\/latest-news\/+/i, "/")
                .replace(/^\/latest-news\/?$/i, "/");

            if (
                pathname !== "/" &&
                !pathname.endsWith("/") &&
                !/\.[a-z0-9]+$/i.test(pathname)
            ) {
                pathname += "/";
            }

            return pathname + parsed.search + parsed.hash;
        } catch (error) {
            return trimmed;
        }
    }

    function normalizeImageUrl(rawImage) {
        if (!rawImage) return "";

        try {
            const base = HOME_URL.endsWith("/") ? HOME_URL : HOME_URL + "/";
            return new URL(String(rawImage).trim(), base).href;
        } catch (error) {
            return "";
        }
    }

    function getImageSource(image) {
        if (!image) return "";
        return (
            image.getAttribute("data-src") ||
            image.getAttribute("data-lazy-src") ||
            image.getAttribute("src") ||
            ""
        );
    }

    function removeDuplicates(articles) {
        const seen = new Set();
        return articles.filter(function (article) {
            if (!article || !article.url || seen.has(article.url)) {
                return false;
            }
            seen.add(article.url);
            return true;
        });
    }

    function getArticles(source) {
        if (!source) return [];

        const selector = [
            ".news-item.post",
            "article",
            ".news-card",
            ".movie-card",
            ".post-card",
            ".latest-news-card",
            ".trending-card",
            ".top-news-card",
            ".review-card",
            ".news-item"
        ].join(",");

        let items = [];
        if (source.matches && source.matches(selector)) {
            items.push(source);
        }
        items.push(...Array.from(source.querySelectorAll(selector)));

        if (!items.length) {
            items = Array.from(source.querySelectorAll("a[href]")).filter(function (link) {
                return Boolean(link.querySelector("img"));
            });
        }

        const articles = items.map(function (item) {
            const image = item.querySelector("img");
            const link = item.matches && item.matches("a[href]")
                ? item
                : item.querySelector("a[href]");

            const titleNode = item.querySelector(
                ".news-content p, " +
                ".news-content h3, " +
                ".news-title, " +
                ".article-title, " +
                "h1, h2, h3, h4, p, .title"
            );

            const title = cleanText(
                titleNode
                    ? titleNode.textContent
                    : (link ? link.textContent : (image ? image.alt : ""))
            );

            const rawImage = getImageSource(image);
            const rawUrl =
                item.getAttribute("data-url") ||
                (link ? link.getAttribute("href") : "");

            return {
                title: title,
                image: normalizeImageUrl(rawImage),
                alt: image ? cleanText(image.getAttribute("alt")) || title : title,
                url: normalizeArticleUrl(rawUrl)
            };
        }).filter(function (article) {
            return Boolean(article.title && article.url);
        });

        return removeDuplicates(articles);
    }

    function getFirstAvailableArticles(doc, ids) {
        if (!doc) return [];
        for (const id of ids) {
            const source = doc.getElementById(id);
            const articles = getArticles(source);
            if (articles.length) {
                return articles;
            }
        }
        return [];
    }

    function getArticlesByHeading(doc, labels) {
        if (!doc) return [];

        const wanted = labels.map(function (label) {
            return cleanText(label).toLowerCase();
        });

        const headings = Array.from(
            doc.querySelectorAll(
                "h1, h2, h3, h4, .section-title, .section-head, .sidebar-title, .category-title"
            )
        );

        for (const heading of headings) {
            const headingText = cleanText(heading.textContent).toLowerCase();
            const matches = wanted.some(function (label) {
                return headingText === label || headingText.includes(label);
            });

            if (!matches) continue;

            let parent = heading;
            for (let level = 0; level < 5 && parent; level++, parent = parent.parentElement) {
                const articles = getArticles(parent);
                if (articles.length) {
                    return articles;
                }
            }
        }

        return [];
    }

    function getSectionArticles(doc, ids, labels) {
        const byId = getFirstAvailableArticles(doc, ids);
        if (byId.length) return byId;
        return getArticlesByHeading(doc, labels);
    }

    function cardHTML(article) {
        const imgTag = article.image
            ? `<img src="${escapeHTML(article.image)}" alt="${escapeHTML(article.alt)}" loading="lazy">`
            : "";

        return `
            <a href="${escapeHTML(article.url)}" class="movie-card">
                ${imgTag}
                <div class="movie-card-content">
                    <h3 class="movie-card-title">${escapeHTML(article.title)}</h3>
                </div>
            </a>
        `;
    }

    function sidebarHTML(article) {
        const imgTag = article.image
            ? `<img src="${escapeHTML(article.image)}" alt="${escapeHTML(article.alt)}" loading="lazy">`
            : "";

        return `
            <a href="${escapeHTML(article.url)}" class="sidebar-item">
                ${imgTag}
                <div class="sidebar-item-title">${escapeHTML(article.title)}</div>
            </a>
        `;
    }

    function show(id, html) {
        const element = document.getElementById(id);
        if (element) {
            element.innerHTML = html;
        }
    }

    /* =====================================
       3. SHARED DOCUMENT FETCHER (SINGLE FLIGHT)
    ===================================== */

    const docCache = new Map();

    async function fetchDocument(url) {
        if (docCache.has(url)) {
            return docCache.get(url);
        }

        const promise = (async function () {
            const sep = url.includes("?") ? "&" : "?";
            const response = await fetch(url + sep + "v=" + Date.now(), {
                cache: "no-store"
            });

            if (!response.ok) {
                throw new Error("Page load failed: " + url + " (" + response.status + ")");
            }

            const html = await response.text();
            return new DOMParser().parseFromString(html, "text/html");
        })().catch(function (error) {
            docCache.delete(url);
            throw error;
        });

        docCache.set(url, promise);
        return promise;
    }

    function getHomepageDocument() {
        return fetchDocument(HOME_URL).catch(function () {
            return fetchDocument("/");
        });
    }

    /* =====================================
       4. SIDEBAR HEIGHT SYNC (NO SCROLLBAR)
    ===================================== */

    function matchSidebarToNationalHeight() {
        const main = document.querySelector(".movies-main");
        const sidebar = document.querySelector(".article-sidebar");

        if (!main || !sidebar) return;

        if (window.innerWidth > 1100) {
            const height = Math.ceil(main.getBoundingClientRect().height);
            sidebar.style.height = height > 0 ? height + "px" : "";
            sidebar.style.maxHeight = height > 0 ? height + "px" : "";
            sidebar.style.overflowY = "visible";
        } else {
            sidebar.style.height = "";
            sidebar.style.maxHeight = "";
            sidebar.style.overflowY = "";
        }
    }

    window.addEventListener("resize", matchSidebarToNationalHeight);

    /* =====================================
       5. LATEST NEWS (#latestNewsGrid / #latestSidebar)
    ===================================== */

    function prepareRawArticle(article) {
        const clone = article.cloneNode(true);

        clone.querySelectorAll("img").forEach(function (img) {
            const src = getImageSource(img);
            if (src) {
                img.src = normalizeImageUrl(src);
            }
            img.loading = "lazy";
        });

        clone.querySelectorAll("a[href]").forEach(function (link) {
            const href = link.getAttribute("href");
            if (href) {
                link.href = normalizeArticleUrl(href);
            }
        });

        const articleUrl = clone.getAttribute("data-url");
        if (articleUrl) {
            clone.style.cursor = "pointer";
            clone.addEventListener("click", function (event) {
                if (event.target.closest("a")) return;
                window.location.href = normalizeArticleUrl(articleUrl);
            });
        }

        return clone;
    }

    function renderRawArticles(target, articles) {
        if (!target || !articles.length) return;
        target.innerHTML = "";
        articles.forEach(function (article) {
            target.appendChild(prepareRawArticle(article));
        });
    }

    async function loadLatestNews() {
        const grid = document.getElementById("latestNewsGrid");
        const sidebar = document.getElementById("latestSidebar");
        if (!grid && !sidebar) return;

        if (grid) grid.innerHTML = "<p>వార్తలు లోడ్ అవుతున్నాయి...</p>";
        if (sidebar) sidebar.innerHTML = "<p>వార్తలు లోడ్ అవుతున్నాయి...</p>";

        for (let attempt = 1; attempt <= 3; attempt++) {
            try {
                const home = await getHomepageDocument();
                const latestSource = home.getElementById("latestNewsSource");
                const latestSection = home.getElementById("latestSection");

                let mainArticles = Array.from(
                    (latestSource || latestSection || document.createDocumentFragment())
                        .querySelectorAll("article.news-item.post, .news-item.post")
                );

                if (!mainArticles.length) {
                    const localSource = document.getElementById("localLatestNewsSource");
                    if (localSource) {
                        mainArticles = Array.from(
                            localSource.querySelectorAll("article.news-item.post, .news-item.post")
                        );
                    }
                }

                const sidebarArticles = latestSection
                    ? Array.from(latestSection.querySelectorAll("article.news-item.post, .news-item.post"))
                    : mainArticles;

                if (mainArticles.length) renderRawArticles(grid, mainArticles);
                if (sidebarArticles.length) renderRawArticles(sidebar, sidebarArticles);

                if (mainArticles.length || sidebarArticles.length) return;
            } catch (error) {
                console.warn("Latest News attempt " + attempt + " failed:", error);
            }

            if (attempt < 3) {
                await new Promise(function (resolve) {
                    setTimeout(resolve, 800 * attempt);
                });
            }
        }

        if (grid && !grid.querySelector(".news-item.post")) {
            grid.innerHTML = "<p>ప్రస్తుతం వార్తలు అందుబాటులో లేవు.</p>";
        }
        if (sidebar && !sidebar.querySelector(".news-item.post")) {
            sidebar.innerHTML = "<p>తాజా వార్తలు అందుబాటులో లేవు.</p>";
        }
    }

    /* =====================================
       6. MOVIE REVIEWS PAGE (#moviesGrid)
    ===================================== */

    function loadMovieReviews() {
        const moviesGrid = document.getElementById("moviesGrid");
        const movieSource = document.getElementById("localMovieReviewsSource");
        if (!moviesGrid || !movieSource) return;

        const articles = movieSource.querySelectorAll(".news-item.post");
        if (!articles.length) {
            moviesGrid.innerHTML = "<p>ప్రస్తుతం మూవీ రివ్యూస్ అందుబాటులో లేవు.</p>";
            return;
        }

        moviesGrid.innerHTML = "";
        articles.forEach(function (article) {
            const clone = article.cloneNode(true);
            const url = clone.getAttribute("data-url");
            const image = clone.querySelector("img");
            const title = clone.querySelector(".news-content p");

            if (!url || !title) return;

            const normalizedUrl = normalizeArticleUrl(url);
            clone.style.cursor = "pointer";
            clone.setAttribute("role", "link");
            clone.setAttribute("tabindex", "0");

            clone.addEventListener("click", function () {
                window.location.href = normalizedUrl;
            });

            clone.addEventListener("keydown", function (event) {
                if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    window.location.href = normalizedUrl;
                }
            });

            if (image) {
                image.loading = "lazy";
                image.onerror = function () {
                    this.style.display = "none";
                };
            }

            moviesGrid.appendChild(clone);
        });
    }

    /* =====================================
       7. NATIONAL / CATEGORY & SIDEBARS
    ===================================== */

    const localNational = getArticles(document.getElementById("localNationalSource"));

    async function loadHomepageNews() {
        const hasNationalGrid = Boolean(document.getElementById("nationalGrid"));
        const hasTopSidebar = Boolean(document.getElementById("topNewsSidebar"));
        const hasTrendingSidebar = Boolean(document.getElementById("trendingSidebar"));

        if (!hasNationalGrid && !hasTopSidebar && !hasTrendingSidebar) return;

        try {
            const home = await getHomepageDocument();

            const homeLatest = getSectionArticles(
                home,
                ["latestNewsSource", "latestGrid", "latestSection", "latestNews", "latestNewsList"],
                ["Latest News", "Latest", "తాజా వార్తలు", "తాజా వార్త"]
            );

            const allLatest = removeDuplicates([...localNational, ...homeLatest]);

            const topNews = getSectionArticles(
                home,
                ["topNewsSource", "topNewsGrid", "topNews", "topStory", "topStoryGrid", "topStorySection", "topNewsSection"],
                ["Top News", "Top Story", "టాప్ న్యూస్", "ముఖ్య వార్తలు", "ప్రధాన వార్తలు"]
            );

            const trending = getSectionArticles(
                home,
                ["trendingSource", "trendingGrid", "trendingSection", "trendingNews", "trendingTrack"],
                ["Trending News", "Trending", "ట్రెండింగ్ న్యూస్", "ట్రెండింగ్"]
            );

            show(
                "nationalGrid",
                allLatest.length
                    ? allLatest.map(cardHTML).join("")
                    : '<div class="loading">తాజా వార్తలు దొరకలేదు.</div>'
            );

            show(
                "topNewsSidebar",
                topNews.length
                    ? topNews.map(sidebarHTML).join("")
                    : '<div class="loading">Top News దొరకలేదు.</div>'
            );

            show(
                "trendingSidebar",
                trending.length
                    ? trending.map(sidebarHTML).join("")
                    : '<div class="loading">Trending News దొరకలేదు.</div>'
            );

            requestAnimationFrame(matchSidebarToNationalHeight);
        } catch (error) {
            console.error("BS360 Homepage Error:", error);
            show("nationalGrid", '<div class="loading">తాజా వార్తలు లోడ్ కాలేదు.</div>');
            show("topNewsSidebar", '<div class="loading">Top News లోడ్ కాలేదు.</div>');
            show("trendingSidebar", '<div class="loading">Trending News లోడ్ కాలేదు.</div>');
        }
    }

    async function loadNationalSidebar() {
        const target = document.getElementById("nationalSidebarArticles");
        if (!target) return;

        try {
            let articles = [...localNational];
            let sectionDoc = null;

            const path = window.location.pathname.toLowerCase();
            const isInternational = path.includes("inter-national") || path.includes("international");

            const candidateUrls = isInternational
                ? ["/inter-national/", "/inter-national.html", "/international/", "/international.html"]
                : ["/national/", "/national.html"];

            for (const candidate of candidateUrls) {
                try {
                    sectionDoc = await fetchDocument(candidate);
                    break;
                } catch (err) {
                    // Try next candidate path
                }
            }

            if (sectionDoc) {
                const found = getSectionArticles(
                    sectionDoc,
                    ["localNationalSource", "nationalNewsSource", "nationalSource", "nationalGrid", "nationalNewsGrid"],
                    ["జాతీయ వార్తలు", "National News", "National", "అంతర్జాతీయ వార్తలు", "International News"]
                );
                articles = articles.concat(found);
            }

            try {
                const home = await getHomepageDocument();
                const homeNational = getSectionArticles(
                    home,
                    ["nationalNewsSource", "nationalSource", "nationalNewsGrid", "nationalGrid", "nationalNewsSection"],
                    ["National News", "జాతీయ వార్తలు", "జాతీయ వార్త"]
                );
                articles = articles.concat(homeNational);
            } catch (homeError) {
                console.warn("Homepage National News Error:", homeError);
            }

            articles = removeDuplicates(articles);

            target.innerHTML = articles.length
                ? articles.map(sidebarHTML).join("")
                : '<p class="loading">జాతీయ వార్తలు దొరకలేదు.</p>';

            requestAnimationFrame(matchSidebarToNationalHeight);
        } catch (error) {
            console.error("National Sidebar Error:", error);
            target.innerHTML = '<p class="loading">జాతీయ వార్తలు లోడ్ కాలేదు.</p>';
        }
    }

    /* =====================================
       8. IMAGE DRAG GUARD & INITIAL RUN
    ===================================== */

    document.querySelectorAll("img").forEach(function (img) {
        img.addEventListener("dragstart", function (event) {
            event.preventDefault();
        });
    });

    loadLatestNews();
    loadMovieReviews();
    loadHomepageNews();
    loadNationalSidebar();

});

/* =====================================
   9. FIXED NAV SPACER
===================================== */

(function () {
    const nav = document.querySelector(".bs-navigation");
    if (!nav) return;

    const spacer = document.createElement("div");
    spacer.className = "bs-nav-spacer";
    nav.insertAdjacentElement("afterend", spacer);

    function syncNavSpace() {
        spacer.style.height = nav.offsetHeight + "px";
    }

    syncNavSpace();
    window.addEventListener("resize", syncNavSpace);
})();




function sidebarHTML(article) {
        const imgTag = article.image
            ? `<img src="${escapeHTML(article.image)}" alt="${escapeHTML(article.alt)}" loading="lazy">`
            : "";

        return `
            <a href="${escapeHTML(article.url)}" class="sidebar-item">
                <div class="sidebar-item-title">${escapeHTML(article.title)}</div>
                ${imgTag}
            </a>
        `;
    }
