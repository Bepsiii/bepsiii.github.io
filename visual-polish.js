(() => {
    'use strict';
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    if (!('IntersectionObserver' in window) || reduced.matches) return;

    const revealSelector = [
        '.home-section .section-heading',
        '.home-section .work-card',
        '.home-section .review-preview',
        '.home-section .hub-card',
        '.setup-page .inventory-section',
        '.reviews-directory .directory-review',
        '.resource-grid .resource-card',
        '.draft-grid .draft-card',
    ].join(', ');

    const nodes = [...document.querySelectorAll(revealSelector)];
    if (!nodes.length) return;

    const observer = new IntersectionObserver(entries => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('is-revealed');
                observer.unobserve(entry.target);
            }
        });
    }, { threshold: 0.02, rootMargin: '0px 0px -10px 0px' });

    nodes.forEach(node => {
        node.classList.add('polish-reveal');
        if (node.getBoundingClientRect().top < innerHeight * 0.98) {
            node.classList.add('is-revealed');
        } else {
            observer.observe(node);
        }
    });

    reduced.addEventListener('change', () => {
        if (reduced.matches) nodes.forEach(node => node.classList.add('is-revealed'));
    });
})();
