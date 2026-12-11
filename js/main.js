/**
 * Ralf D. Müller - Personal Website
 * Main JavaScript
 * Version: 1.0.0
 */

(function() {
    'use strict';

    // Signal that JS is active (progressive enhancement for animations)
    document.documentElement.classList.add('js-enabled');

    const currentYear = new Date().getFullYear();
    document.querySelectorAll('.current-year').forEach(el => {
        el.textContent = String(currentYear);
    });

    // Mobile Menu Toggle
    const mobileMenuBtn = document.querySelector('.mobile-menu-btn');
    const navLinks = document.querySelector('.nav-links');

    if (mobileMenuBtn && navLinks) {
        if (!navLinks.id) {
            navLinks.id = 'primary-navigation';
        }
        mobileMenuBtn.setAttribute('aria-controls', navLinks.id);
        mobileMenuBtn.setAttribute('aria-expanded', 'false');

        function closeMobileMenu() {
            navLinks.classList.remove('active');
            mobileMenuBtn.classList.remove('active');
            mobileMenuBtn.setAttribute('aria-expanded', 'false');
        }

        mobileMenuBtn.addEventListener('click', function() {
            const isActive = navLinks.classList.toggle('active');
            mobileMenuBtn.classList.toggle('active', isActive);
            mobileMenuBtn.setAttribute('aria-expanded', String(isActive));
        });

        // Close menu when clicking a link
        navLinks.querySelectorAll('a').forEach(link => {
            link.addEventListener('click', () => {
                closeMobileMenu();
            });
        });

        document.addEventListener('keydown', function(e) {
            if (e.key === 'Escape') {
                closeMobileMenu();
            }
        });
    }

    // Smooth scroll for anchor links
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', function(e) {
            e.preventDefault();
            const target = document.querySelector(this.getAttribute('href'));
            if (target) {
                const headerOffset = 80;
                const elementPosition = target.getBoundingClientRect().top;
                const offsetPosition = elementPosition + window.pageYOffset - headerOffset;

                window.scrollTo({
                    top: offsetPosition,
                    behavior: 'smooth'
                });
            }
        });
    });

    // Navbar background on scroll
    const navbar = document.querySelector('.navbar');
    if (navbar) {
        window.addEventListener('scroll', function() {
            if (window.scrollY > 50) {
                navbar.classList.add('scrolled');
            } else {
                navbar.classList.remove('scrolled');
            }
        });
    }

    // Intersection Observer for fade-in animations
    const observerOptions = {
        threshold: 0.1,
        rootMargin: '0px 0px -50px 0px'
    };

    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.remove('hidden');
                entry.target.classList.add('visible');
                observer.unobserve(entry.target);
            }
        });
    }, observerOptions);

    // Observe elements with animate class (only if motion is preferred)
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        document.querySelectorAll('.talk-card, .publication-card, .social-link').forEach(el => {
            el.classList.add('animate', 'hidden');
            observer.observe(el);
        });
    }
    // Year tabs of the talks page.
    //
    // The page lists every year as a section with a link to it. Here the
    // links become tabs: one year is shown, the arrow keys move between years.
    const tabsNav = document.getElementById('tabs-nav');
    if (tabsNav) {
        const tabs = Array.from(tabsNav.querySelectorAll('.tab-btn'));
        const panels = tabs.map(tab => document.getElementById(tab.getAttribute('href').slice(1)));
        const select = function(index, focus) {
            tabs.forEach((tab, i) => {
                const on = i === index;
                tab.classList.toggle('active', on);
                tab.setAttribute('aria-selected', String(on));
                tab.tabIndex = on ? 0 : -1;
                panels[i].hidden = !on;
            });
            if (focus) tabs[index].focus();
        };
        tabsNav.setAttribute('role', 'tablist');
        tabs.forEach((tab, i) => {
            tab.setAttribute('role', 'tab');
            tab.id = 'tab-' + panels[i].id;
            tab.setAttribute('aria-controls', panels[i].id);
            panels[i].setAttribute('role', 'tabpanel');
            panels[i].setAttribute('aria-labelledby', tab.id);
            tab.addEventListener('click', function(e) {
                e.preventDefault();
                select(i, false);
            });
            tab.addEventListener('keydown', function(e) {
                const last = tabs.length - 1;
                const next = { ArrowRight: i === last ? 0 : i + 1, ArrowLeft: i === 0 ? last : i - 1, Home: 0, End: last }[e.key];
                if (next !== undefined) {
                    e.preventDefault();
                    select(next, true);
                } else if (e.key === ' ') {
                    e.preventDefault();
                    select(i, false);
                }
            });
        });
        tabsNav.parentElement.classList.add('tabs-enhanced');
        // A link to a year (talks.html#talks-2024) opens that year.
        const linked = panels.findIndex(panel => '#' + panel.id === window.location.hash);
        select(linked === -1 ? 0 : linked, false);
    }

    // Conference cards of the home page.
    //
    // The cards are part of the page. What a card opens (the talks held at
    // that conference) is one file the build wrote; it is loaded with the
    // first click.
    const conferenceCards = document.querySelectorAll('.conference-card[data-conference]');
    if (conferenceCards.length > 0) {
        const lightbox = document.createElement('div');
        lightbox.className = 'conf-lightbox';
        lightbox.setAttribute('aria-hidden', 'true');
        lightbox.innerHTML = '<div class="conf-lightbox-content" role="dialog" aria-modal="true" aria-labelledby="conf-lightbox-title">' +
            '<button class="conf-lightbox-close" type="button" aria-label="Schließen">×</button>' +
            '<div class="conf-lightbox-header"></div><div class="conf-lightbox-body"></div></div>';
        document.body.appendChild(lightbox);
        const closeButton = lightbox.querySelector('.conf-lightbox-close');
        const header = lightbox.querySelector('.conf-lightbox-header');
        const body = lightbox.querySelector('.conf-lightbox-body');

        let opener = null;
        const close = function() {
            lightbox.classList.remove('visible');
            lightbox.setAttribute('aria-hidden', 'true');
            if (opener) opener.focus();
        };
        closeButton.addEventListener('click', close);
        lightbox.addEventListener('click', function(e) {
            if (e.target === lightbox) close();
        });
        document.addEventListener('keydown', function(e) {
            // Only when open: otherwise Escape would pull the focus away from wherever it is.
            if (e.key === 'Escape' && lightbox.classList.contains('visible')) close();
        });

        let details = null;
        const load = function() {
            details = details || fetch('data/conference-details.json').then(response => {
                if (!response.ok) throw new Error('HTTP ' + response.status);
                return response.json();
            });
            return details;
        };
        conferenceCards.forEach(card => {
            card.addEventListener('click', function() {
                opener = card;
                load().then(all => {
                    // The reader has moved on while the file was loading: do not pull them back.
                    if (document.activeElement !== card) return;
                    const entry = all[card.getAttribute('data-conference')];
                    if (!entry) return;
                    // Both parts are HTML the build wrote from the site's own data, escaped there.
                    header.innerHTML = entry.header;
                    body.innerHTML = entry.body;
                    lightbox.classList.add('visible');
                    lightbox.setAttribute('aria-hidden', 'false');
                    // The dialog was hidden until this moment, and a hidden button takes no focus:
                    // let the browser apply the new style first.
                    void lightbox.offsetWidth;
                    closeButton.focus();
                }).catch(error => {
                    details = null;
                    console.error('Konferenz-Details nicht geladen:', error);
                });
            });
        });
    }

    // YouTube video lightbox.
    //
    // A link with data-youtube opens its video in a lightbox. Without
    // JavaScript it stays a normal link to YouTube. Nothing is requested
    // from YouTube before the click; the player comes from
    // youtube-nocookie.com. Links added later (talks list) work as well,
    // because the click is caught on the document.
    const YOUTUBE_ID = /^[\w-]{11}$/;
    const youtubeIdOf = function(link) {
        const given = link.getAttribute('data-youtube');
        if (YOUTUBE_ID.test(given)) return given;
        try {
            const url = new URL(link.href);
            const host = url.hostname.replace(/^www\./, '');
            let id = null;
            if (host === 'youtu.be') id = url.pathname.slice(1);
            else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
                id = url.searchParams.get('v') || (url.pathname.match(/^\/(?:embed|shorts|live)\/([^/?]+)/) || [])[1];
            }
            return YOUTUBE_ID.test(id) ? id : null;
        } catch (e) {
            return null;
        }
    };

    let lightbox = null;
    let lightboxContainer = null;
    let lightboxFrame = null;
    let lightboxClose = null;
    let previouslyFocusedElement = null;

    const closeLightbox = function() {
        if (!lightbox || !lightbox.classList.contains('active')) return;
        lightbox.classList.remove('active');
        lightbox.setAttribute('aria-hidden', 'true');
        // The player is removed, not emptied: setting src again would leave an
        // entry in the history, and "Back" would load the video once more.
        if (lightboxFrame) lightboxFrame.remove();
        lightboxFrame = null;
        document.body.style.overflow = '';
        if (previouslyFocusedElement && typeof previouslyFocusedElement.focus === 'function') {
            previouslyFocusedElement.focus();
        }
    };

    // The lightbox is built on first use, so no page has to carry its markup.
    const ensureLightbox = function() {
        if (lightbox) return;
        const english = document.documentElement.lang === 'en';
        lightbox = document.getElementById('video-lightbox');
        if (!lightbox) {
            lightbox = document.createElement('div');
            lightbox.id = 'video-lightbox';
            lightbox.className = 'video-lightbox';
            lightbox.setAttribute('aria-hidden', 'true');
            const content = document.createElement('div');
            content.className = 'video-lightbox-content';
            content.setAttribute('role', 'dialog');
            content.setAttribute('aria-modal', 'true');
            content.setAttribute('aria-label', english ? 'Video player' : 'Video-Player');
            const close = document.createElement('button');
            close.className = 'video-lightbox-close';
            close.setAttribute('aria-label', english ? 'Close' : 'Schließen');
            close.textContent = '\u00d7';
            const container = document.createElement('div');
            container.className = 'video-container';
            content.appendChild(close);
            content.appendChild(container);
            lightbox.appendChild(content);
            document.body.appendChild(lightbox);
        }
        lightboxContainer = lightbox.querySelector('.video-container');
        lightboxClose = lightbox.querySelector('.video-lightbox-close');
        if (lightboxClose) lightboxClose.addEventListener('click', closeLightbox);
        lightbox.addEventListener('click', function(e) {
            if (e.target === lightbox) closeLightbox();
        });
    };

    document.addEventListener('click', function(e) {
        const link = e.target.closest ? e.target.closest('a[data-youtube]') : null;
        // A click with a modifier key means "open elsewhere": leave it to the browser.
        if (!link || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        const videoId = youtubeIdOf(link);
        if (!videoId) return;
        e.preventDefault();
        ensureLightbox();
        previouslyFocusedElement = link;
        if (lightboxFrame) lightboxFrame.remove();
        lightboxFrame = document.createElement('iframe');
        lightboxFrame.id = 'video-iframe';
        lightboxFrame.title = 'YouTube Video';
        lightboxFrame.setAttribute('allow', 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture');
        lightboxFrame.setAttribute('allowfullscreen', '');
        lightboxFrame.src = 'https://www.youtube-nocookie.com/embed/' + videoId + '?autoplay=1';
        lightboxContainer.appendChild(lightboxFrame);
        // A portrait video (a Short) gets a portrait player.
        lightbox.classList.toggle('portrait', link.hasAttribute('data-youtube-portrait'));
        lightbox.classList.add('active');
        lightbox.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden';
        if (lightboxClose) lightboxClose.focus();
    });

    document.addEventListener('keydown', function(e) {
        if (e.key === 'Escape') closeLightbox();
    });

    // Heading anchors: auto-generate IDs and hover-visible permalinks on h2/h3
    // inside .article-content. Preserves any pre-existing id attributes.
    const articleContent = document.querySelector('.article-content');
    if (articleContent) {
        const slugify = function(text) {
            return text
                .toLowerCase()
                .normalize('NFKD').replace(/[̀-ͯ]/g, '')
                .replace(/ß/g, 'ss')
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-+|-+$/g, '');
        };
        const used = new Set();
        articleContent.querySelectorAll('h2, h3').forEach(function(h) {
            let id = h.id;
            if (!id) {
                const base = slugify(h.textContent) || 'section';
                let unique = base;
                let i = 2;
                while (used.has(unique) || document.getElementById(unique)) {
                    unique = base + '-' + i++;
                }
                id = unique;
                h.id = id;
            }
            used.add(id);
            if (!h.querySelector('.heading-anchor')) {
                const a = document.createElement('a');
                a.className = 'heading-anchor';
                a.href = '#' + id;
                a.setAttribute('aria-label', 'Permalink to "' + h.textContent.trim() + '"');
                a.textContent = '§';
                h.appendChild(a);
            }
        });
        // If the URL had a hash that matched a JS-assigned ID, scroll to it now
        if (window.location.hash && window.location.hash.length > 1) {
            const target = document.getElementById(window.location.hash.slice(1));
            if (target) {
                target.scrollIntoView();
            }
        }
    }
})();
