// Collapsible sections that remember whether they were open.

for (const panel of document.querySelectorAll('details.panel')) {
    const key = `ambience-machine.open.${panel.id}`;
    try {
        panel.open = localStorage.getItem(key) !== 'false';
    } catch {
        // disabled storage: leave it as is
    }
    panel.addEventListener('toggle', () => {
        try {
            localStorage.setItem(key, panel.open);
        } catch {
            // ignore quota / disabled storage
        }
    });
    // Buttons in the header do their own thing without toggling the section.
    panel.querySelector('summary').addEventListener('click', (e) => {
        if (e.target.closest('button')) e.preventDefault();
    });
}
