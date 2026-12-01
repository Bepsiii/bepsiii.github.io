(() => {
    'use strict';
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const fine = matchMedia('(hover: hover) and (pointer: fine)');
    const cardSelector = '.hero-showcase, .work-card, .review-preview, .hub-card, .directory-review, .resource-card, .gear-panel, .interest-card, .draft-card';

    // Single delegated pointer spotlight & micro-tilt controller
    let activeCard = null;
    let rafId = 0;
    let lastEvent = null;

    const resetCard = card => {
        if (!card) return;
        ['--card-x', '--card-y', '--tilt-x', '--tilt-y'].forEach(prop => card.style.removeProperty(prop));
    };

    document.addEventListener('pointermove', event => {
        if (reduced.matches || !fine.matches || event.pointerType === 'touch') return;
        const card = event.target?.closest?.(cardSelector);
        if (activeCard && activeCard !== card) resetCard(activeCard);
        activeCard = card;
        if (!card) return;
        lastEvent = event;
        if (!rafId) {
            rafId = requestAnimationFrame(() => {
                rafId = 0;
                if (!activeCard || !lastEvent) return;
                const rect = activeCard.getBoundingClientRect();
                if (!rect.width || !rect.height) return;
                const x = (lastEvent.clientX - rect.left) / rect.width;
                const y = (lastEvent.clientY - rect.top) / rect.height;
                activeCard.style.setProperty('--card-x', `${(x * 100).toFixed(1)}%`);
                activeCard.style.setProperty('--card-y', `${(y * 100).toFixed(1)}%`);
                const maxTilt = activeCard.matches('.gear-panel, .resource-card') ? 1.4 : 2.6;
                activeCard.style.setProperty('--tilt-x', `${((0.5 - y) * maxTilt).toFixed(2)}deg`);
                activeCard.style.setProperty('--tilt-y', `${((x - 0.5) * maxTilt).toFixed(2)}deg`);
            });
        }
    }, { passive: true });

    document.addEventListener('pointerout', event => {
        if (!activeCard) return;
        if (!event.relatedTarget || !activeCard.contains(event.relatedTarget)) {
            resetCard(activeCard);
            activeCard = null;
        }
    }, { passive: true });

    // Staggered GPU scroll-reveal across all pages
    if ('IntersectionObserver' in window) {
        const revealSelector = [
            '.home-section .section-heading',
            '.home-section .work-card',
            '.home-section .review-preview',
            '.home-section .hub-card',
            '.contact-callout',
            '.setup-page .desk-explorer',
            '.setup-page .inventory-section',
            '.reviews-directory .directory-review',
            '.resource-grid .resource-card',
            '.about-layout > *',
            '.interest-grid .interest-card',
            '.draft-grid .draft-card',
            '.contact-layout > *',
        ].join(', ');

        const nodes = [...document.querySelectorAll(revealSelector)];
        if (nodes.length) {
            const observer = new IntersectionObserver(entries => {
                entries.forEach(entry => {
                    if (entry.isIntersecting) {
                        entry.target.classList.add('is-revealed');
                        observer.unobserve(entry.target);
                    }
                });
            }, { threshold: 0.04, rootMargin: '0px 0px -24px 0px' });

            nodes.forEach((node, index) => {
                node.classList.add('polish-reveal');
                node.style.setProperty('--reveal-delay', `${(index % 4) * 50}ms`);
                // Immediately reveal elements already within the initial viewport
                if (node.getBoundingClientRect().top < innerHeight * 0.94) {
                    node.classList.add('is-revealed');
                } else {
                    observer.observe(node);
                }
            });

            const showAll = () => {
                if (reduced.matches) nodes.forEach(node => node.classList.add('is-revealed'));
            };
            reduced.addEventListener('change', showAll);
            showAll();
        }
    }
})();
