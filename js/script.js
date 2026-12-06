(function () {
    "use strict";

    var API_BASE = "https://valorant-api.com/v1";
    var MEDIA_HOST = "media.valorant-api.com";
    var agentGrid = document.getElementById("agent-grid");
    var mapGrid = document.getElementById("map-grid");
    var agentStatus = document.getElementById("agent-status");
    var mapStatus = document.getElementById("map-status");
    var agentError = document.getElementById("agent-error");
    var mapError = document.getElementById("map-error");
    var currentRole = "all";
    var agents = [];
    var intro;
    var introClosing = false;
    var introTimer = 0;
    var focusBeforeIntro = null;
    var siteContent = [
        document.querySelector(".skip-link"),
        document.querySelector(".site-header"),
        document.querySelector("main"),
        document.querySelector(".site-footer")
    ];

    function createIntro() {
        document.body.insertAdjacentHTML("afterbegin",
            '<section class="intro-screen" id="intro-screen" role="dialog" aria-modal="true" aria-labelledby="intro-title" hidden>' +
            '<div class="intro-grid" aria-hidden="true"></div><div class="intro-scanline" aria-hidden="true"></div>' +
            '<div class="intro-content"><p class="intro-kicker"><span class="live-dot" aria-hidden="true"></span> TACTICAL SHOOTER // FIELD GUIDE</p>' +
            '<button class="intro-title" id="intro-title" type="button" aria-label="Enter the VALORANT field guide"><span>VALORANT</span></button>' +
            '<p class="intro-subtitle">AIM. PLAN. MAKE YOUR PLAY.</p>' +
            '</div>' +
            '<div class="intro-flash" aria-hidden="true"></div><div class="intro-impact" aria-hidden="true"></div></section>');
        intro = document.getElementById("intro-screen");
    }

    function closeIntro() {
        if (!intro || intro.hidden || introClosing) {
            return;
        }
        introClosing = true;
        window.clearTimeout(introTimer);
        intro.classList.remove("is-firing", "is-entering");
        intro.classList.add("is-exiting");
        window.setTimeout(function () {
            intro.hidden = true;
            introClosing = false;
            document.body.classList.remove("intro-active");
            siteContent.forEach(function (element) {
                if (element) {
                    element.inert = false;
                }
            });
            var focusTarget = focusBeforeIntro && document.contains(focusBeforeIntro)
                ? focusBeforeIntro
                : document.querySelector("main");
            if (focusTarget && focusTarget.tagName === "MAIN") {
                focusTarget.setAttribute("tabindex", "-1");
            }
            if (focusTarget) {
                focusTarget.focus({ preventScroll: true });
            }
        }, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 60 : 460);
    }

    function openIntro(returnFocus) {
        if (!intro || !intro.hidden) {
            return;
        }
        focusBeforeIntro = returnFocus || document.activeElement;
        introClosing = false;
        intro.classList.remove("is-exiting", "is-firing", "is-entering");
        intro.hidden = false;
        document.body.classList.add("intro-active");
        siteContent.forEach(function (element) {
            if (element) {
                element.inert = true;
            }
        });
        window.requestAnimationFrame(function () {
            intro.classList.add("is-entering");
        });
        document.getElementById("intro-title").focus({ preventScroll: true });
    }

    function fireIntro() {
        if (!intro || intro.hidden || introClosing || intro.classList.contains("is-firing")) {
            return;
        }
        intro.classList.remove("is-entering");
        intro.classList.add("is-firing");
        introTimer = window.setTimeout(closeIntro, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 50 : 680);
    }

    createIntro();
    document.getElementById("intro-title").addEventListener("click", fireIntro);
    document.addEventListener("keydown", function (event) {
        if (!intro.hidden && event.key === "Escape") {
            closeIntro();
        }
    });

    document.querySelectorAll(".intro-replay").forEach(function (link) {
        link.addEventListener("click", function (event) {
            event.preventDefault();
            openIntro(link);
        });
    });

    var shouldAutoPlay = false;
    try {
        shouldAutoPlay = window.sessionStorage.getItem("valorant-field-guide-intro-seen") !== "true";
        if (shouldAutoPlay) {
            window.sessionStorage.setItem("valorant-field-guide-intro-seen", "true");
        }
    } catch (error) {
        shouldAutoPlay = true;
    }
    if (shouldAutoPlay) {
        openIntro(null);
    } else {
        intro.hidden = true;
    }

    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches && "IntersectionObserver" in window) {
        document.body.classList.add("motion-ready");
        var revealObserver = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (entry.isIntersecting) {
                    entry.target.classList.add("is-visible");
                    revealObserver.unobserve(entry.target);
                }
            });
        }, { rootMargin: "0px 0px -55px 0px", threshold: 0.06 });

        function observeReveals(root) {
            root.querySelectorAll(".reveal:not(.is-visible)").forEach(function (element, index) {
                element.style.setProperty("--reveal-delay", Math.min(index % 8, 5) * 65 + "ms");
                revealObserver.observe(element);
            });
        }

        observeReveals(document);
        window.addEventListener("scroll", updateScrollProgress, { passive: true });
        window.addEventListener("resize", updateScrollProgress);
        updateScrollProgress();

        function updateScrollProgress() {
            var scrollable = document.documentElement.scrollHeight - window.innerHeight;
            var progress = scrollable > 0 ? window.scrollY / scrollable : 0;
            document.querySelector(".scroll-progress span").style.transform = "scaleX(" + progress + ")";
        }

        window.observePageReveals = observeReveals;
    }

    function escapeHTML(value) {
        return String(value || "").replace(/[&<>"']/g, function (character) {
            return {
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            }[character];
        });
    }

    function assetURL(value) {
        if (!value) {
            return "";
        }

        try {
            var url = new URL(value);
            return url.protocol === "https:" && url.hostname === MEDIA_HOST ? url.href : "";
        } catch (error) {
            return "";
        }
    }

    function localAsset(folder, name, suffix, extension) {
        var slug = String(name || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
        return "images/" + folder + "/" + slug + suffix + "." + (extension || "png");
    }

    async function fetchData(endpoint) {
        var response = await fetch(API_BASE + endpoint);
        if (!response.ok) {
            throw new Error("Game data request failed with status " + response.status);
        }
        var payload = await response.json();
        if (!payload || !Array.isArray(payload.data)) {
            throw new Error("Game data response was not in the expected format.");
        }
        return payload.data;
    }

    function abilityMarkup(ability) {
        var icon = assetURL(ability.displayIcon);
        var image = icon
            ? '<img src="' + escapeHTML(icon) + '" alt="" loading="lazy">'
            : '<span class="ability-icon-empty" aria-hidden="true"></span>';
        var description = ability.description || "No description is available for this ability.";
        return '<li class="ability-item">' + image +
            '<div><strong>' + escapeHTML(ability.displayName || "Ability") + '</strong>' +
            '<p>' + escapeHTML(description) + '</p></div></li>';
    }

    function agentMarkup(agent) {
        var portrait = localAsset("agents", agent.displayName, "");
        var role = agent.role && agent.role.displayName ? agent.role.displayName : "Agent";
        var abilities = Array.isArray(agent.abilities) ? agent.abilities.filter(function (ability) {
            return ability.displayName && ability.slot !== "Passive";
        }) : [];
        var abilityList = abilities.length
            ? abilities.map(abilityMarkup).join("")
            : '<li class="ability-item"><div><p>Ability details are not available.</p></div></li>';

        return '<article class="agent-card reveal" data-role="' + escapeHTML(role.toLowerCase()) + '">' +
            '<div class="agent-art-wrap">' +
            (portrait
                ? '<img class="agent-art" src="' + escapeHTML(portrait) + '" alt="' + escapeHTML(agent.displayName) + ' character artwork" loading="lazy">'
                : '<div class="agent-art no-art" role="img" aria-label="Artwork unavailable for ' + escapeHTML(agent.displayName) + '"></div>') +
            '</div>' +
            '<div class="agent-card-copy">' +
            '<span class="agent-role">' + escapeHTML(role) + '</span>' +
            '<h3 class="agent-name">' + escapeHTML(agent.displayName || "Unknown agent") + '</h3>' +
            '<p class="agent-description">' + escapeHTML(agent.description || "No agent biography is available.") + '</p>' +
            '<details class="agent-details"><summary>Open agent dossier</summary>' +
            '<ul class="ability-list">' + abilityList + '</ul></details>' +
            '</div></article>';
    }

    function renderAgents() {
        var query = document.getElementById("agent-search").value.trim().toLowerCase();
        var filtered = agents.filter(function (agent) {
            var role = agent.role && agent.role.displayName ? agent.role.displayName.toLowerCase() : "";
            var matchesRole = currentRole === "all" || role === currentRole;
            var haystack = [agent.displayName, role, agent.description].join(" ").toLowerCase();
            return matchesRole && haystack.indexOf(query) !== -1;
        });

        agentGrid.innerHTML = filtered.length
            ? filtered.map(agentMarkup).join("")
            : '<p class="no-results">No agents match that search. Try another name or role.</p>';
        if (window.observePageReveals) {
            window.observePageReveals(agentGrid);
        }

        var count = filtered.length + (filtered.length === 1 ? " agent" : " agents");
        agentStatus.textContent = count + " shown · " + agents.length + " playable agents in the live directory.";
    }

    async function loadAgents() {
        agentError.hidden = true;
        agentStatus.textContent = "Connecting to the live agent directory…";
        try {
            var data = await fetchData("/agents?isPlayableCharacter=true");
            agents = data.filter(function (agent) {
                return agent && agent.isPlayableCharacter && agent.displayName;
            }).sort(function (a, b) {
                return a.displayName.localeCompare(b.displayName);
            });
            renderAgents();
        } catch (error) {
            agentGrid.innerHTML = "";
            agentStatus.textContent = "Live agent data is unavailable.";
            agentError.hidden = false;
        }
    }

    function mapMarkup(map, index) {
        var splash = localAsset("maps", map.displayName, "-splash", "jpg");
        var plan = localAsset("maps", map.displayName, "-layout");
        var description = map.tacticalDescription || map.narrativeDescription || "Explore the angles, routes and site approaches on this battlefield.";
        var mapImage = splash
            ? '<img class="map-splash" src="' + escapeHTML(splash) + '" alt="' + escapeHTML(map.displayName) + ' in-game map artwork" loading="lazy">'
            : "";
        var planImage = plan
            ? '<img class="map-plan" src="' + escapeHTML(plan) + '" alt="Overhead tactical layout of ' + escapeHTML(map.displayName) + '" loading="lazy">'
            : "";

        return '<article class="map-card reveal">' +
            '<div class="map-card-visual">' + mapImage +
            '<span class="map-number">MAP / ' + String(index + 1).padStart(2, "0") + '</span></div>' +
            '<div class="map-card-body"><div class="map-card-copy"><h3>' + escapeHTML(map.displayName) + '</h3>' +
            '<p>' + escapeHTML(description) + '</p></div>' +
            planImage + (planImage ? '<p class="map-plan-label">TACTICAL LAYOUT</p>' : '') + '</div></article>';
    }

    async function loadMaps() {
        mapError.hidden = true;
        mapStatus.textContent = "Loading map intel…";
        try {
            var data = await fetchData("/maps");
            var tacticalMaps = data.filter(function (map) {
                return map && map.displayName && map.tacticalDescription && (map.splash || map.listViewIcon);
            }).sort(function (a, b) {
                return a.displayName.localeCompare(b.displayName);
            });
            mapGrid.innerHTML = tacticalMaps.length
                ? tacticalMaps.map(mapMarkup).join("")
                : '<p class="no-results map-empty">No tactical map data is available right now.</p>';
            if (window.observePageReveals) {
                window.observePageReveals(mapGrid);
            }
            mapStatus.textContent = tacticalMaps.length + (tacticalMaps.length === 1 ? " tactical map entry loaded." : " tactical map entries loaded.");
        } catch (error) {
            mapGrid.innerHTML = "";
            mapStatus.textContent = "Live map data is unavailable.";
            mapError.hidden = false;
        }
    }

    document.querySelectorAll(".filter-btn").forEach(function (button) {
        button.addEventListener("click", function () {
            currentRole = button.getAttribute("data-filter") || "all";
            document.querySelectorAll(".filter-btn").forEach(function (filterButton) {
                var active = filterButton === button;
                filterButton.classList.toggle("is-active", active);
                filterButton.setAttribute("aria-pressed", String(active));
            });
            renderAgents();
        });
    });

    var agentSearch = document.getElementById("agent-search");
    if (agentSearch) {
        agentSearch.addEventListener("input", renderAgents);
    }

    document.querySelectorAll("[data-retry]").forEach(function (button) {
        button.addEventListener("click", function () {
            if (button.getAttribute("data-retry") === "agents") {
                loadAgents();
            } else {
                loadMaps();
            }
        });
    });

    var menuToggle = document.querySelector(".menu-toggle");
    var navLinks = document.getElementById("nav-links");
    if (menuToggle && navLinks) {
        menuToggle.addEventListener("click", function () {
            var expanded = menuToggle.getAttribute("aria-expanded") === "true";
            menuToggle.setAttribute("aria-expanded", String(!expanded));
            navLinks.classList.toggle("is-open", !expanded);
        });
        navLinks.querySelectorAll("a").forEach(function (link) {
            link.addEventListener("click", function () {
                menuToggle.setAttribute("aria-expanded", "false");
                navLinks.classList.remove("is-open");
            });
        });
    }

    var pageNavigationPending = false;
    document.querySelectorAll(".nav-links a").forEach(function (link) {
        link.addEventListener("click", function (event) {
            if (pageNavigationPending || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ||
                link.target || link.hasAttribute("download") || link.classList.contains("intro-replay") ||
                window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
                return;
            }

            var destination = new URL(link.href, window.location.href);
            if (destination.origin !== window.location.origin ||
                (destination.pathname === window.location.pathname && destination.search === window.location.search)) {
                return;
            }

            event.preventDefault();
            pageNavigationPending = true;
            document.body.classList.add("page-leaving");
            window.setTimeout(function () {
                window.location.assign(destination.href);
            }, 320);
        });
    });

    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        document.body.classList.add("page-entering");
        window.setTimeout(function () {
            document.body.classList.remove("page-entering");
        }, 700);
    }

    var sectionLinks = document.querySelectorAll('.nav-links a[href^="#"]');
    var observedSections = document.querySelectorAll("main section[id]");
    if ("IntersectionObserver" in window) {
        observedSections.forEach(function (section) {
            section.querySelectorAll(".feature-panel, .feature-details > summary, .section-heading, .role-strip, .directory-tools, .map-key, .round-aside, .system-card, .arsenal-block, .mode-list article, .resource-grid a, .flow-step, .intel-grid > *").forEach(function (element) {
                element.classList.add("reveal");
            });
        });
        if (window.observePageReveals) {
            window.observePageReveals(document);
        }
    }
    if ("IntersectionObserver" in window) {
        var observer = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (!entry.isIntersecting) {
                    return;
                }
                sectionLinks.forEach(function (link) {
                    link.classList.toggle("active", link.getAttribute("href") === "#" + entry.target.id);
                });
            });
        }, { rootMargin: "-30% 0px -60% 0px" });
        observedSections.forEach(function (section) {
            observer.observe(section);
        });
    }

    if (agentGrid) {
        loadAgents();
    }
    if (mapGrid) {
        loadMaps();
    }
})();
