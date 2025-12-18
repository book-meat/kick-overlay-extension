document.addEventListener('DOMContentLoaded', function() {
    const hideButtonCheckbox = document.getElementById('hideButton');
    const twitchUsernameInput = document.getElementById('twitchUsername');
    const kickUsernameInput = document.getElementById('kickUsername');
    const addMappingBtn = document.getElementById('addMapping');
    const cancelMappingBtn = document.getElementById('cancelMapping');
    const showAddFormBtn = document.getElementById('showAddForm');
    const addMappingForm = document.getElementById('addMappingForm');
    const mappingsList = document.getElementById('mappingsList');
    const saveSettingsBtn = document.getElementById('saveSettings');
    const expandMappingsBtn = document.getElementById('expandMappings');
    const mappingsDrawer = document.getElementById('mappingsDrawer');

    let usernameMappings = {};
    let isDrawerOpen = true;

    function loadSettings() {
        chrome.storage.sync.get(['kickOverlay_hideButton', 'kickOverlay_usernameMappings'], function(result) {
            hideButtonCheckbox.checked = result.kickOverlay_hideButton === true;
            
            if (result.kickOverlay_usernameMappings) {
                usernameMappings = result.kickOverlay_usernameMappings;
            }
            
            renderMappings();
        });
    }

    function renderMappings() {
        mappingsList.innerHTML = '';
        
        const entries = Object.entries(usernameMappings);
        
        if (entries.length === 0) {
            mappingsList.innerHTML = '<div class="empty-message">No custom mappings yet</div>';
        } else {
            entries.forEach(([twitch, kick]) => {
                const item = document.createElement('div');
                item.className = 'mapping-item';
                item.innerHTML = `
                    <div class="mapping-text">
                        <strong>${twitch}</strong> <span class="arrow">→</span> <strong>${kick}</strong>
                    </div>
                    <button class="remove-btn" data-twitch="${twitch}">Remove</button>
                `;
                mappingsList.appendChild(item);
            });

            document.querySelectorAll('.remove-btn').forEach(btn => {
                btn.addEventListener('click', function() {
                    const twitch = this.getAttribute('data-twitch');
                    delete usernameMappings[twitch];
                    renderMappings();
                });
            });
        }
    }

    expandMappingsBtn.addEventListener('click', function() {
        isDrawerOpen = !isDrawerOpen;
        if (isDrawerOpen) {
            mappingsDrawer.classList.remove('collapsed');
            expandMappingsBtn.classList.remove('collapsed');
        } else {
            mappingsDrawer.classList.add('collapsed');
            expandMappingsBtn.classList.add('collapsed');
            addMappingForm.style.display = 'none';
        }
    });

    showAddFormBtn.addEventListener('click', function() {
        addMappingForm.style.display = 'block';
        showAddFormBtn.style.display = 'none';
        twitchUsernameInput.focus();
    });

    cancelMappingBtn.addEventListener('click', function() {
        addMappingForm.style.display = 'none';
        showAddFormBtn.style.display = 'flex';
        twitchUsernameInput.value = '';
        kickUsernameInput.value = '';
    });

    addMappingBtn.addEventListener('click', function() {
        const twitch = twitchUsernameInput.value.trim().toLowerCase();
        const kick = kickUsernameInput.value.trim().toLowerCase();

        if (twitch && kick) {
            usernameMappings[twitch] = kick;
            twitchUsernameInput.value = '';
            kickUsernameInput.value = '';
            addMappingForm.style.display = 'none';
            showAddFormBtn.style.display = 'flex';
            renderMappings();
        }
    });

    twitchUsernameInput.addEventListener('keypress', function(e) {
        if (e.key === 'Enter') {
            e.preventDefault();
            kickUsernameInput.focus();
        }
    });

    kickUsernameInput.addEventListener('keypress', function(e) {
        if (e.key === 'Enter') {
            e.preventDefault();
            addMappingBtn.click();
        }
    });

    saveSettingsBtn.addEventListener('click', function() {
        chrome.storage.sync.set({
            'kickOverlay_hideButton': hideButtonCheckbox.checked,
            'kickOverlay_usernameMappings': usernameMappings
        }, function() {
            chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
                if (tabs[0]) {
                    chrome.tabs.sendMessage(tabs[0].id, {
                        type: 'settingsUpdated',
                        hideButton: hideButtonCheckbox.checked,
                        usernameMappings: usernameMappings
                    }).catch(() => {
                        console.log('Could not send message to tab');
                    });
                }
            });

            saveSettingsBtn.textContent = 'Saved!';
            saveSettingsBtn.style.background = '#4CAF50';
            
            setTimeout(() => {
                saveSettingsBtn.textContent = 'Save Settings';
                saveSettingsBtn.style.background = '#39ff14';
            }, 1500);
        });
    });

    loadSettings();
});

