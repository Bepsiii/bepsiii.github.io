/**
 * Bepsi Website — Core UI, Navigation & Interaction Controller
 * Lean, zero-bloat vanilla ES2022 module.
 */

const SCRIPT_URL = document.currentScript?.src || document.baseURI;
const SITE_ROOT = new URL(SCRIPT_URL.includes('/assets/') ? '../' : '.', SCRIPT_URL);
const SafeStorage = {
    get(kind, key) { try { return window[kind].getItem(key); } catch { return null; } },
    set(kind, key, value) { try { window[kind].setItem(key, value); } catch {} }
};

if (typeof Node !== 'undefined' && !Node.prototype.closest) {
    Node.prototype.closest = function(selector) {
        let el = this.nodeType === 1 ? this : this.parentElement;
        while (el && el.nodeType === 1) {
            if (el.matches && el.matches(selector)) return el;
            el = el.parentElement;
        }
        return null;
    };
}

// Instant theme application before paint to prevent FOUC
(function initInstantTheme() {
    const savedTheme = SafeStorage.get('localStorage', 'bepsi_theme');
    document.documentElement.setAttribute('data-theme', savedTheme || 'dark');
})();

document.addEventListener('DOMContentLoaded', () => {
    initApp();
});

async function initApp() {
    await ensureSharedComponents();

    const yearEl = document.getElementById('current-year');
    if (yearEl) yearEl.textContent = String(new Date().getFullYear());

    ActiveNav.init();
    LinkPrefetcher.init();
    Toast.init();
    ThemeManager.init();
    UnifiedScroll.init();
    MobileNav.init();
    ClipboardManager.init();
    FormValidator.init();
    CardEffects.init();
    initResourceFilter();
    initSetupScrollSpy();
}

async function ensureSharedComponents() {
    const headerContainer = document.getElementById('header-placeholder');
    const footerContainer = document.getElementById('footer-placeholder');

    const needsHeader = headerContainer && !headerContainer.querySelector('#navbar');
    const needsFooter = footerContainer && !footerContainer.querySelector('footer');
    if (!needsHeader && !needsFooter) return;

    const jobs = [];
    if (needsHeader) {
        const cached = SafeStorage.get('sessionStorage', 'bepsi_cached_header');
        if (cached) headerContainer.innerHTML = cached;
        jobs.push(
            fetch(new URL('header.html', SITE_ROOT))
                .then(r => r.ok ? r.text() : '')
                .then(html => {
                    if (html && html !== cached) {
                        headerContainer.innerHTML = html;
                        SafeStorage.set('sessionStorage', 'bepsi_cached_header', html);
                    }
                })
                .catch(() => {})
        );
    }
    if (needsFooter) {
        const cached = SafeStorage.get('sessionStorage', 'bepsi_cached_footer');
        if (cached) footerContainer.innerHTML = cached;
        jobs.push(
            fetch(new URL('footer.html', SITE_ROOT))
                .then(r => r.ok ? r.text() : '')
                .then(html => {
                    if (html && html !== cached) {
                        footerContainer.innerHTML = html;
                        SafeStorage.set('sessionStorage', 'bepsi_cached_footer', html);
                    }
                })
                .catch(() => {})
        );
    }
    await Promise.allSettled(jobs);
}

const A11yAnnouncer = {
    announce(message) {
        let announcer = document.getElementById('a11y-announcer');
        if (!announcer) {
            announcer = document.createElement('div');
            announcer.id = 'a11y-announcer';
            announcer.className = 'sr-only';
            announcer.setAttribute('aria-live', 'polite');
            announcer.setAttribute('aria-atomic', 'true');
            document.body.appendChild(announcer);
        }
        announcer.textContent = '';
        setTimeout(() => { announcer.textContent = message; }, 40);
    }
};

const ThemeManager = {
    init() {
        this.updateButtons();
        window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', e => {
            if (!SafeStorage.get('localStorage', 'bepsi_theme')) {
                this.setTheme(e.matches ? 'dark' : 'light', false);
            }
        });
        document.addEventListener('click', e => {
            if (e.target?.closest?.('[data-theme-toggle]')) this.toggleTheme();
        });
    },

    getTheme() {
        return document.documentElement.getAttribute('data-theme') || 'dark';
    },

    setTheme(theme, save = true) {
        const apply = () => {
            document.documentElement.classList.add('theme-transitioning');
            document.documentElement.setAttribute('data-theme', theme);
            if (save) SafeStorage.set('localStorage', 'bepsi_theme', theme);
            this.updateButtons();
            A11yAnnouncer.announce(`Theme changed to ${theme} mode.`);
            setTimeout(() => document.documentElement.classList.remove('theme-transitioning'), 320);
        };
        apply();
    },

    toggleTheme() {
        this.setTheme(this.getTheme() === 'dark' ? 'light' : 'dark', true);
    },

    updateButtons() {
        const currentTheme = this.getTheme();
        const label = `Switch to ${currentTheme === 'dark' ? 'Light' : 'Dark'} mode`;
        document.querySelectorAll('[data-theme-toggle]').forEach(btn => {
            btn.setAttribute('aria-label', label);
            btn.setAttribute('title', label);
            btn.setAttribute('aria-pressed', String(currentTheme === 'light'));
        });
    }
};

const UnifiedScroll = {
    lastScrollY: 0,
    headerThreshold: 100,
    ticking: false,

    init() {
        let progressBar = document.getElementById('scroll-progress-bar');
        if (!progressBar) {
            progressBar = document.createElement('div');
            progressBar.id = 'scroll-progress-bar';
            progressBar.className = 'scroll-progress-bar';
            progressBar.setAttribute('aria-hidden', 'true');
            document.body.prepend(progressBar);
        }

        const circumference = 2 * Math.PI * 19;
        let backBtn = document.getElementById('back-to-top-btn');
        if (!backBtn) {
            backBtn = document.createElement('button');
            backBtn.type = 'button';
            backBtn.id = 'back-to-top-btn';
            backBtn.className = 'back-to-top-btn';
            backBtn.setAttribute('aria-label', 'Back to top of page');
            backBtn.innerHTML = `
                <svg class="back-to-top-ring" viewBox="0 0 44 44" aria-hidden="true">
                    <circle class="ring-track" cx="22" cy="22" r="19" fill="none" stroke-width="2"></circle>
                    <circle class="ring-progress" cx="22" cy="22" r="19" fill="none" stroke-width="2" stroke-dasharray="${circumference.toFixed(2)}" stroke-dashoffset="${circumference.toFixed(2)}"></circle>
                </svg>
                <svg class="w-4 h-4 relative z-10" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 15l7-7 7 7"/>
                </svg>
            `;
            document.body.appendChild(backBtn);
        }

        const ringProgress = backBtn.querySelector('.ring-progress');
        const scrollToTop = () => {
            const instant = matchMedia('(prefers-reduced-motion: reduce)').matches;
            window.scrollTo({ top: 0, behavior: instant ? 'instant' : 'smooth' });
            A11yAnnouncer.announce('Scrolled to top.');
        };

        backBtn.addEventListener('click', scrollToTop);
        document.addEventListener('click', e => {
            if (e.target?.closest?.('[data-scroll-top]')) scrollToTop();
        });

        const navbar = document.getElementById('navbar');
        const mobileMenu = document.getElementById('mobile-menu');

        const onScroll = () => {
            if (this.ticking) return;
            this.ticking = true;
            requestAnimationFrame(() => {
                const currentScrollY = window.scrollY;
                const docHeight = document.documentElement.scrollHeight - document.documentElement.clientHeight;
                const ratio = docHeight > 0 ? Math.min(1, Math.max(0, currentScrollY / docHeight)) : 0;

                progressBar.style.width = `${(ratio * 100).toFixed(2)}%`;
                if (ringProgress) {
                    ringProgress.style.strokeDashoffset = `${(circumference * (1 - ratio)).toFixed(2)}`;
                }

                if (navbar) {
                    navbar.classList.toggle('header-scrolled', currentScrollY > 30);
                    const menuOpen = mobileMenu && !mobileMenu.classList.contains('hidden');
                    const hideHeader = !menuOpen && currentScrollY > this.headerThreshold && currentScrollY > this.lastScrollY;
                    navbar.classList.toggle('header-hidden', hideHeader);
                    document.body.classList.toggle('nav-hidden', hideHeader);
                }

                backBtn.classList.toggle('visible', currentScrollY > 320);
                this.lastScrollY = Math.max(0, currentScrollY);
                this.ticking = false;
            });
        };

        window.addEventListener('scroll', onScroll, { passive: true });
        onScroll();
    }
};

const MobileNav = {
    init() {
        const btn = document.getElementById('mobile-menu-button');
        const menu = document.getElementById('mobile-menu');
        const backdrop = document.getElementById('mobile-menu-backdrop');
        const navbar = document.getElementById('navbar');
        if (!btn || !menu) return;

        const openMenu = () => {
            navbar?.classList.remove('header-hidden');
            document.body.classList.remove('nav-hidden');
            btn.classList.add('is-active');
            btn.setAttribute('aria-expanded', 'true');
            menu.classList.remove('hidden');
            requestAnimationFrame(() => menu.classList.add('is-open'));
            backdrop?.classList.add('active');
            document.body.style.overflow = 'hidden';
            menu.querySelector('a, button, [tabindex="0"]')?.focus();
        };

        const closeMenu = (restoreFocus = true) => {
            btn.classList.remove('is-active');
            btn.setAttribute('aria-expanded', 'false');
            menu.classList.remove('is-open');
            menu.classList.add('hidden');
            backdrop?.classList.remove('active');
            document.body.style.overflow = '';
            if (restoreFocus) btn.focus();
        };

        btn.addEventListener('click', () => {
            btn.getAttribute('aria-expanded') === 'true' ? closeMenu() : openMenu();
        });

        backdrop?.addEventListener('click', () => closeMenu());
        menu.addEventListener('click', e => {
            if (e.target?.closest?.('a')) closeMenu(false);
        });

        document.addEventListener('keydown', e => {
            if (menu.classList.contains('hidden')) return;
            if (e.key === 'Escape') {
                closeMenu();
                return;
            }
            if (e.key === 'Tab') {
                const focusables = menu.querySelectorAll('a, button, [tabindex="0"]');
                if (!focusables.length) return;
                const first = focusables[0];
                const last = focusables[focusables.length - 1];
                if (e.shiftKey && document.activeElement === first) {
                    last.focus();
                    e.preventDefault();
                } else if (!e.shiftKey && document.activeElement === last) {
                    first.focus();
                    e.preventDefault();
                }
            }
        });
    }
};

const ClipboardManager = {
    init() {
        document.body.addEventListener('click', async e => {
            const btn = e.target?.closest?.('[data-copy], [data-copy-target]');
            if (!btn) return;
            let textToCopy = btn.getAttribute('data-copy');
            const targetSelector = btn.getAttribute('data-copy-target');
            if (targetSelector) {
                const targetEl = document.querySelector(targetSelector);
                if (targetEl) textToCopy = targetEl.value || targetEl.textContent;
            }
            if (!textToCopy) return;
            try {
                await navigator.clipboard.writeText(textToCopy);
                btn.classList.add('copied');
                let tooltip = btn.querySelector('.copy-tooltip, .tooltip');
                if (!tooltip) {
                    tooltip = document.createElement('span');
                    tooltip.className = 'copy-tooltip';
                    tooltip.textContent = 'Copied!';
                    btn.appendChild(tooltip);
                }
                A11yAnnouncer.announce(`Copied "${textToCopy}" to clipboard.`);
                Toast.show(`Copied to clipboard: ${textToCopy.length > 28 ? textToCopy.substring(0, 25) + '...' : textToCopy}`);
                setTimeout(() => btn.classList.remove('copied'), 2000);
            } catch {}
        });
    }
};

const FormValidator = {
    init() {
        document.querySelectorAll('form[data-validate="true"], .validate-form').forEach(form => {
            form.setAttribute('novalidate', 'true');
            form.querySelectorAll('input, textarea, select').forEach(field => {
                field.addEventListener('blur', () => this.validateField(field));
                field.addEventListener('input', () => {
                    if (field.getAttribute('aria-invalid') === 'true') this.validateField(field);
                });
            });

            form.addEventListener('submit', async e => {
                e.preventDefault();
                if (!this.validateForm(form)) return;
                const submitBtn = form.querySelector('button[type="submit"]');
                const originalBtnHtml = submitBtn ? submitBtn.innerHTML : '';
                if (submitBtn) {
                    submitBtn.classList.add('btn-loading');
                    submitBtn.disabled = true;
                    submitBtn.innerHTML = `<span class="spinner"></span><span>Submitting...</span>`;
                }
                try {
                    const action = form.getAttribute('action');
                    if (action && action.startsWith('http')) {
                        const response = await fetch(action, {
                            method: form.method || 'POST',
                            body: new FormData(form),
                            headers: { 'Accept': 'application/json' }
                        });
                        if (!response.ok) throw new Error('Message could not be sent');
                    } else {
                        throw new Error('No form endpoint configured');
                    }
                    form.querySelector('.submission-error')?.remove();
                    this.showSuccess(form);
                } catch {
                    let error = form.querySelector('.submission-error');
                    if (!error) {
                        error = document.createElement('p');
                        error.className = 'submission-error';
                        error.setAttribute('role', 'alert');
                        form.appendChild(error);
                    }
                    error.textContent = 'Your message could not be sent. Please try again or use the email link.';
                } finally {
                    if (submitBtn) {
                        submitBtn.classList.remove('btn-loading');
                        submitBtn.disabled = false;
                        submitBtn.innerHTML = originalBtnHtml;
                    }
                }
            });
        });

        document.addEventListener('click', e => {
            const resetBtn = e.target?.closest?.('[data-form-reset]');
            if (!resetBtn) return;
            const targetFormId = resetBtn.getAttribute('data-form-reset');
            const form = document.getElementById(targetFormId);
            const successCard = document.getElementById(`${targetFormId}-success`);
            if (form) { form.reset(); form.style.display = 'block'; }
            if (successCard) successCard.classList.remove('active');
        });
    },

    validateField(field) {
        const group = field.closest('.form-group') || field.parentElement;
        let errorMsg = group.querySelector('.form-error-msg');
        let isValid = true;
        let message = '';

        if (field.hasAttribute('required') && !field.value.trim()) {
            isValid = false;
            message = 'This field is required.';
        } else if (field.type === 'email' && field.value.trim()) {
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(field.value.trim())) {
                isValid = false;
                message = 'Please enter a valid email address.';
            }
        } else if (field.getAttribute('minlength') && field.value.length < parseInt(field.getAttribute('minlength'), 10)) {
            isValid = false;
            message = `Must be at least ${field.getAttribute('minlength')} characters.`;
        }

        if (!isValid) {
            field.setAttribute('aria-invalid', 'true');
            group.classList.add('has-error');
            if (!errorMsg) {
                errorMsg = document.createElement('div');
                errorMsg.className = 'form-error-msg';
                errorMsg.id = `err-${Math.random().toString(36).slice(2, 11)}`;
                group.appendChild(errorMsg);
            }
            field.setAttribute('aria-describedby', errorMsg.id);
            errorMsg.innerHTML = `<svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg><span>${message}</span>`;
        } else {
            field.removeAttribute('aria-invalid');
            group.classList.remove('has-error');
            errorMsg?.remove();
        }
        return isValid;
    },

    validateForm(form) {
        let isFormValid = true;
        form.querySelectorAll('input, textarea, select').forEach(field => {
            if (!this.validateField(field) && isFormValid) {
                field.focus();
                isFormValid = false;
            }
        });
        return isFormValid;
    },

    showSuccess(form) {
        form.style.display = 'none';
        const formId = form.id || 'contact-form';
        const successCard = document.getElementById(`${formId}-success`);
        if (successCard) successCard.classList.add('active');
        A11yAnnouncer.announce('Form submitted successfully!');
    }
};

const CardEffects = {
    init() {
        const isTouch = matchMedia('(hover: none)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches;
        document.querySelectorAll('.glow-card, .soft-card').forEach(card => {
            card.classList.add('glow-card');
            if (!isTouch) card.classList.add('float-card');
        });
        if (isTouch) return;

        document.addEventListener('mousemove', e => {
            const card = e.target?.closest?.('.glow-card');
            if (!card) return;
            const rect = card.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            card.style.setProperty('--mouse-x', `${x}px`);
            card.style.setProperty('--mouse-y', `${y}px`);
        }, { passive: true });
    }
};

const ActiveNav = {
    init() {
        const rawPath = window.location.pathname.split('/').pop() || 'index.html';
        const cleanCurrent = rawPath.replace(/\.html$/, '').toLowerCase();
        const normalizedCurrent = cleanCurrent === 'resources1' ? 'resources' : cleanCurrent;

        document.querySelectorAll('#navbar a, #mobile-menu a').forEach(link => {
            const href = link.getAttribute('href');
            if (!href || href.startsWith('#') || href.startsWith('http')) return;
            const targetPage = href.split('/').pop().replace(/\.html$/, '').toLowerCase();
            const normalizedTarget = targetPage === 'resources1' ? 'resources' : targetPage;

            const isMatch = (normalizedCurrent === '' && (normalizedTarget === 'index' || normalizedTarget === '')) ||
                            (normalizedCurrent === 'index' && normalizedTarget === 'index') ||
                            (normalizedCurrent === normalizedTarget) ||
                            (normalizedCurrent.includes('review') && normalizedTarget === 'reviews');

            if (isMatch) {
                link.setAttribute('aria-current', 'page');
                if (link.classList.contains('nav-link-item')) link.classList.add('active');
                if (link.closest('#mobile-menu')) link.classList.add('active', 'mobile-nav-item');
            } else {
                link.classList.remove('active');
                link.removeAttribute('aria-current');
            }
        });
    }
};

const LinkPrefetcher = {
    prefetchedUrls: new Set(),
    init() {
        if (window.location.protocol === 'file:') return;
        const triggerPrefetch = e => {
            const link = e.target?.closest?.('a');
            if (!link) return;
            const href = link.getAttribute('href');
            if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:') || link.target === '_blank' || link.hasAttribute('download')) return;
            try {
                const url = new URL(link.href, window.location.href);
                if (url.origin !== window.location.origin) return;
                if (this.prefetchedUrls.has(url.pathname)) return;
                this.prefetchedUrls.add(url.pathname);
                const prefetchLink = document.createElement('link');
                prefetchLink.rel = 'prefetch';
                prefetchLink.href = url.pathname;
                prefetchLink.as = 'document';
                document.head.appendChild(prefetchLink);
            } catch {}
        };
        document.addEventListener('mouseover', triggerPrefetch, { passive: true });
        document.addEventListener('touchstart', triggerPrefetch, { passive: true });
    }
};

const Toast = {
    container: null,
    init() {
        if (!this.container) {
            this.container = document.querySelector('.bepsi-toast-container');
            if (!this.container) {
                this.container = document.createElement('div');
                this.container.className = 'bepsi-toast-container';
                this.container.setAttribute('aria-live', 'polite');
                document.body.appendChild(this.container);
            }
        }
    },
    show(message, duration = 2400) {
        this.init();
        const toast = document.createElement('div');
        toast.className = 'bepsi-toast';
        toast.innerHTML = `<svg class="w-4 h-4 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"/></svg><span>${message}</span>`;
        this.container.appendChild(toast);
        requestAnimationFrame(() => toast.classList.add('show'));
        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => toast.remove(), 350);
        }, duration);
    }
};

function initResourceFilter() {
    const container = document.getElementById('filter-container') || document.getElementById('dashboard-filter-container');
    const searchInput = document.getElementById('resource-search');
    const items = document.querySelectorAll('.resource-item');
    if (!container && !searchInput) return;

    const buttons = container ? container.querySelectorAll('.resource-filter-btn, .filter-btn, .dashboard-filter-btn') : [];
    let currentFilter = 'all';
    let currentSearch = '';

    const applyFilters = () => {
        let visibleCount = 0;
        const q = currentSearch.trim().toLowerCase();

        items.forEach(item => {
            const category = item.getAttribute('data-category') || '';
            const matchesCategory = currentFilter === 'all' || category === currentFilter;
            const title = (item.querySelector('h3')?.textContent || '').toLowerCase();
            const desc = (item.querySelector('p')?.textContent || '').toLowerCase();
            const matchesSearch = !q || title.includes(q) || desc.includes(q);
            const matchesSaved = !document.getElementById('saved-resources-only')?.checked || item.dataset.resourceSaved === 'true';

            if (matchesCategory && matchesSearch && matchesSaved) {
                item.classList.remove('hidden');
                item.style.display = '';
                visibleCount++;
            } else {
                item.classList.add('hidden');
                item.style.display = 'none';
            }
        });

        let emptyState = document.getElementById('resource-empty-state');
        if (visibleCount === 0 && items.length > 0) {
            if (!emptyState) {
                emptyState = document.createElement('div');
                emptyState.id = 'resource-empty-state';
                emptyState.className = 'filter-empty-state';
                emptyState.innerHTML = `
                    <h3 class="text-xl font-bold mb-2">No matching resources</h3>
                    <p class="text-sm mb-4" style="color: var(--text-muted);">Try adjusting your search query or selecting a different category.</p>
                    <button type="button" id="clear-resource-filters" class="btn-outline text-xs py-2 px-4">Reset filters</button>
                `;
                items[0].parentElement?.appendChild(emptyState);
                document.getElementById('clear-resource-filters')?.addEventListener('click', () => {
                    currentFilter = 'all';
                    currentSearch = '';
                    if (searchInput) searchInput.value = '';
                    const savedOnly = document.getElementById('saved-resources-only');
                    if (savedOnly) savedOnly.checked = false;
                    buttons.forEach(b => b.classList.toggle('active', b.getAttribute('data-filter') === 'all'));
                    applyFilters();
                });
            }
            emptyState.style.display = 'block';
        } else if (emptyState) {
            emptyState.style.display = 'none';
        }
    };

    buttons.forEach(btn => {
        btn.addEventListener('click', e => {
            e.preventDefault();
            buttons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentFilter = btn.getAttribute('data-filter') || 'all';
            applyFilters();
        });
    });

    searchInput?.addEventListener('input', e => {
        currentSearch = e.target.value;
        applyFilters();
    });
    document.getElementById('saved-resources-only')?.addEventListener('change', applyFilters);
    document.addEventListener('resource-saved-change', applyFilters);
}

function initSetupScrollSpy() {
    const jumpLinks = document.querySelectorAll('nav[aria-label="Setup Sections"] a');
    const sections = document.querySelectorAll('#workstation, #peripherals, #audio, #ecosystem');
    if (!jumpLinks.length || !sections.length) return;

    const onScroll = () => {
        const scrollPos = window.scrollY + 220;
        sections.forEach(section => {
            if (scrollPos >= section.offsetTop && scrollPos < section.offsetTop + section.offsetHeight) {
                const id = section.getAttribute('id');
                jumpLinks.forEach(link => {
                    link.classList.toggle('active', link.getAttribute('href') === `#${id}`);
                });
            }
        });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    document.getElementById('copy-specs-btn')?.addEventListener('click', () => {
        const specsSummary = "Bepsi's setup\n\n" + [...sections].map(s => s.dataset.originalSpecs || s.innerText.trim()).join('\n\n');
        navigator.clipboard.writeText(specsSummary).then(() => {
            Toast.show('Full system specs copied to clipboard!');
        }).catch(() => {
            Toast.show('Failed to copy specs');
        });
    });
}

window.ThemeManager = ThemeManager;
window.Toast = Toast;
window.ActiveNav = ActiveNav;
window.LinkPrefetcher = LinkPrefetcher;
