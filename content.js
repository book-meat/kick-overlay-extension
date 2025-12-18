(async function () {
    let currentChannel = null;
    let overlay = null;
    let toggleButton = null;
    let iframe = null;
    let cleanupInterval = null;
    let removeControlsInterval = null;

    function waitForTwitchPlayer() {
        return new Promise(resolve => {
            const check = setInterval(() => {
                const playerOverlay = document.querySelector(".video-player__overlay");
                const video = document.querySelector("video");
                if (playerOverlay && video) {
                    clearInterval(check);
                    resolve({ playerOverlay, video });
                }
            }, 300);
        });
    }

    function getCurrentChannel() {
        return window.location.pathname.split("/")[1]?.toLowerCase();
    }

    let cachedMappings = {};
    let cachedHideButton = false;

    function loadSettingsFromStorage() {
        return new Promise((resolve) => {
            chrome.storage.sync.get(['kickOverlay_usernameMappings', 'kickOverlay_hideButton'], function(result) {
                cachedMappings = result.kickOverlay_usernameMappings || {};
                cachedHideButton = result.kickOverlay_hideButton === true;
                resolve();
            });
        });
    }

    function getKickUsername(twitchUsername) {
        if (cachedMappings[twitchUsername]) {
            return cachedMappings[twitchUsername];
        }
        return twitchUsername;
    }

    function shouldHideButton() {
        return cachedHideButton;
    }

    function checkKickStreamExists(channelName) {
        return new Promise((resolve) => {
            const testImg = new Image();
            const timeout = setTimeout(() => {
                resolve(false);
            }, 5000);

            fetch(`https://kick.com/api/v2/channels/${channelName}`, {
                method: 'HEAD',
                mode: 'no-cors'
            }).then(() => {
                clearTimeout(timeout);
                resolve(true);
            }).catch(() => {
                clearTimeout(timeout);
                resolve(true);
            });
        });
    }

    let twitchVolume = parseFloat(localStorage.getItem("twitchVolume")) || 0.5;
    let kickVolume = parseFloat(localStorage.getItem("kickVolume")) || 1.0;

    function getTwitchVideo() {
        return document.querySelector("video");
    }

    function saveTwitchVolume() {
        const video = getTwitchVideo();
        if (video && !video.muted) {
            twitchVolume = video.volume;
            localStorage.setItem("twitchVolume", twitchVolume);
        }
    }

    function muteTwitch() {
        const video = getTwitchVideo();
        if (video) {
            saveTwitchVolume();
            video.muted = true;
            video.volume = 0;
        }
    }

    function restoreTwitchVolume() {
        const video = getTwitchVideo();
        if (video) {
            video.muted = false;
            video.volume = twitchVolume;
        }
    }

    function muteKick() {
        if (iframe && iframe.contentWindow) {
            iframe.contentWindow.postMessage({
                type: "setKickVolume",
                volume: 0
            }, "https://player.kick.com");
        }
    }

    function restoreKickVolume() {
        if (iframe && iframe.contentWindow) {
            iframe.contentWindow.postMessage({
                type: "setKickVolume",
                volume: kickVolume
            }, "https://player.kick.com");
        }
        const volumeSlider = document.getElementById("kickVolumeSlider");
        const volumeValue = document.getElementById("kickVolumeValue");
        const volumeIcon = document.getElementById("kickVolumeIcon");
        
        if (volumeSlider && volumeValue && volumeIcon) {
            volumeSlider.value = Math.round(kickVolume * 100);
            volumeValue.textContent = Math.round(kickVolume * 100);
            const vol = Math.round(kickVolume * 100);
            if (vol == 0) {
                volumeIcon.innerHTML = '<path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/>';
            } else if (vol < 50) {
                volumeIcon.innerHTML = '<path d="M7 9v6h4l5 5V4l-5 5H7z"/>';
            } else {
                volumeIcon.innerHTML = '<path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z"/>';
            }
        }
    }

    function removeKickOverlayControls() {
        const iframe = document.getElementById("kickOverlayFrameFull");
        if (!iframe || !iframe.contentWindow) return;

        try {
            const iframeDoc = iframe.contentWindow.document;
            const controls = iframeDoc.querySelectorAll(".z-controls");
            controls.forEach(el => el.remove());
        } catch (e) {
        }
    }

    function cleanup() {
        if (overlay && overlay.parentNode) {
            overlay.remove();
        }
        if (toggleButton && toggleButton.parentNode) {
            toggleButton.remove();
        }
        if (cleanupInterval) {
            clearInterval(cleanupInterval);
        }
        if (removeControlsInterval) {
            clearInterval(removeControlsInterval);
        }
        overlay = null;
        toggleButton = null;
        iframe = null;
    }

    async function initializeKickOverlay() {
        const twitchName = getCurrentChannel();
        if (!twitchName || twitchName.length < 2) return;

        if (currentChannel === twitchName) return;

        cleanup();
        currentChannel = twitchName;

        const kickName = getKickUsername(twitchName);
        const kickUrl = `https://player.kick.com/${kickName}?autoplay=true&muted=true`;

        overlay = document.createElement("div");
        overlay.id = "kickOverlayFullReplace";

    overlay.innerHTML = `
        <iframe 
            src="${kickUrl}" 
            allowfullscreen 
            frameborder="0"
            id="kickOverlayFrameFull"
            allow="autoplay; fullscreen"
        ></iframe>

        <div id="kickControlsBlocker"></div>
        <div id="kickVolumeControl">
            <button id="kickMuteBtn" title="Mute/Unmute">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="white" id="kickVolumeIcon">
                    <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z"/>
                </svg>
            </button>
            <input type="range" id="kickVolumeSlider" min="0" max="100" value="100">
            <span id="kickVolumeValue">100</span>
        </div>
        <div id="kickPlayerControls">
            <button id="kickTheaterBtn" title="Theater Mode (alt+t)">
                <svg width="24" height="24" viewBox="0 0 24 24">
                    <path fill="white" d="M2 5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5Zm14 0h4v14h-4V5Zm-2 0H4v14h10V5Z"/>
                </svg>
            </button>
            <button id="kickFullscreenBtn" title="Fullscreen (f)">
                <svg width="24" height="24" viewBox="0 0 24 24">
                    <path fill="white" d="M8 3v2H3.996v4H2V3h6ZM2 15v6h6v-2H4v-4H2Zm18.002 0-.024 4H16v2h6v-6h-1.998ZM22 9V3h-5.993v2H20l.002 4H22Z"/>
                </svg>
            </button>
        </div>
        <button id="kickHideBtn">
            <img src="${chrome.runtime.getURL('icons/Twitch-Symbol.webp')}" alt="Show Twitch">
        </button>
    `;

        toggleButton = document.createElement("button");
        toggleButton.id = "kickShowBtn";
        toggleButton.innerHTML = `<img src="${chrome.runtime.getURL('icons/Kick-Symbol.png')}" alt="Show Kick">`;

        await waitForTwitchPlayer();

        const playerOverlay = document.querySelector(".video-player__overlay");
        if (!playerOverlay) return;

        playerOverlay.appendChild(overlay);
        
        if (!shouldHideButton()) {
            playerOverlay.appendChild(toggleButton);
        }

        iframe = document.getElementById("kickOverlayFrameFull");

        let kickStreamExists = false;

        iframe.addEventListener("error", () => {
            console.log("Kick stream not found for", twitchName);
            cleanup();
        });

        iframe.addEventListener("load", () => {
            kickStreamExists = true;
            setTimeout(removeKickOverlayControls, 500);
            setTimeout(removeKickOverlayControls, 1500);
            setTimeout(removeKickOverlayControls, 3000);
        });

        setTimeout(() => {
            if (!kickStreamExists) {
                console.log("Kick stream validation timeout for", twitchName);
            }
        }, 10000);
        const volumeSlider = document.getElementById("kickVolumeSlider");
        const volumeValue = document.getElementById("kickVolumeValue");
        const muteBtn = document.getElementById("kickMuteBtn");
        const volumeIcon = document.getElementById("kickVolumeIcon");
        
        let isMuted = false;
        let lastVolume = Math.round(kickVolume * 100);

        function updateVolumeIcon(volume) {
            if (volume == 0 || isMuted) {
                volumeIcon.innerHTML = '<path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/>';
            } else if (volume < 50) {
                volumeIcon.innerHTML = '<path d="M7 9v6h4l5 5V4l-5 5H7z"/>';
            } else {
                volumeIcon.innerHTML = '<path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z"/>';
            }
        }

        function setVolume(volume) {
            volumeValue.textContent = volume;
            const volumeDecimal = volume / 100;
            kickVolume = volumeDecimal;
            localStorage.setItem("kickVolume", kickVolume);
            
            if (iframe && iframe.contentWindow) {
                iframe.contentWindow.postMessage({
                    type: "setKickVolume",
                    volume: volumeDecimal
                }, "https://player.kick.com");
            }
            
            updateVolumeIcon(volume);
        }

        volumeSlider.addEventListener("input", (e) => {
            const volume = e.target.value;
            isMuted = false;
            setVolume(volume);
        });

        muteBtn.addEventListener("click", () => {
            if (isMuted) {
                isMuted = false;
                volumeSlider.value = lastVolume;
                setVolume(lastVolume);
            } else {
                isMuted = true;
                lastVolume = volumeSlider.value;
                volumeSlider.value = 0;
                setVolume(0);
            }
        });

        volumeSlider.value = Math.round(kickVolume * 100);
        volumeValue.textContent = Math.round(kickVolume * 100);
        updateVolumeIcon(kickVolume * 100);

        overlay.style.display = "none";
        toggleButton.style.display = "block";
        
        removeControlsInterval = setInterval(removeKickOverlayControls, 500);

        document.getElementById("kickHideBtn").onclick = () => {
            muteKick();
            overlay.style.display = "none";
            toggleButton.style.display = "block";
            restoreTwitchVolume();
        };

        toggleButton.onclick = () => {
            saveTwitchVolume();
            overlay.style.display = "flex";
            toggleButton.style.display = "none";
            muteTwitch();
            setTimeout(() => {
                restoreKickVolume();
            }, 300);
        };

        const fullscreenBtn = document.getElementById("kickFullscreenBtn");
        
        function updateFullscreenIcon() {
            if (document.fullscreenElement) {
                fullscreenBtn.innerHTML = `
                    <svg width="24" height="24" viewBox="0 0 24 24">
                        <path fill="white" d="M7 10V8h3V6H4v6h2Zm-2 4v6h6v-2H8v-4H6Zm14-4h-2v4h-4v2h6v-6Zm-2-4h-4v2h4v2h2V6h-2Z"/>
                    </svg>
                `;
                fullscreenBtn.title = "Exit Fullscreen (f)";
            } else {
                fullscreenBtn.innerHTML = `
                    <svg width="24" height="24" viewBox="0 0 24 24">
                        <path fill="white" d="M8 3v2H3.996v4H2V3h6ZM2 15v6h6v-2H4v-4H2Zm18.002 0-.024 4H16v2h6v-6h-1.998ZM22 9V3h-5.993v2H20l.002 4H22Z"/>
                    </svg>
                `;
                fullscreenBtn.title = "Fullscreen (f)";
            }
        }

        document.addEventListener("fullscreenchange", updateFullscreenIcon);
        
        fullscreenBtn.onclick = () => {
            const playerContainer = document.querySelector(".video-player__container");
            if (playerContainer) {
                if (!document.fullscreenElement) {
                    playerContainer.requestFullscreen().catch(err => {
                        console.log("Fullscreen error:", err);
                    });
                } else {
                    document.exitFullscreen();
                }
            }
        };

        document.getElementById("kickTheaterBtn").onclick = () => {
            const theaterBtn = document.querySelector('[aria-label*="Theatre Mode"]');
            if (theaterBtn) {
                theaterBtn.click();
            }
        };

        document.addEventListener("keydown", (e) => {
            if (overlay && overlay.style.display === "flex") {
                if (e.key === "f" || e.key === "F") {
                    e.preventDefault();
                    fullscreenBtn.click();
                }
                if (e.altKey && (e.key === "t" || e.key === "T")) {
                    e.preventDefault();
                    document.getElementById("kickTheaterBtn").click();
                }
            }
        });
    }

    loadSettingsFromStorage().then(() => {
    initializeKickOverlay();
    });

    const observer = new MutationObserver(() => {
        const newChannel = getCurrentChannel();
        if (newChannel && newChannel !== currentChannel) {
            initializeKickOverlay();
        }
    });

    observer.observe(document.body, {
        childList: true,
        subtree: true
    });

    let lastUrl = location.href;
    new MutationObserver(() => {
        const url = location.href;
        if (url !== lastUrl) {
            lastUrl = url;
            setTimeout(initializeKickOverlay, 1000);
        }
    }).observe(document, { subtree: true, childList: true });

    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
        if (message.type === 'settingsUpdated') {
            if (message.hideButton !== undefined) {
                cachedHideButton = message.hideButton;
            if (toggleButton) {
                if (message.hideButton) {
                    if (toggleButton.parentNode) {
                        toggleButton.remove();
                    }
                } else {
                    const playerOverlay = document.querySelector(".video-player__overlay");
                    if (playerOverlay && !toggleButton.parentNode) {
                        playerOverlay.appendChild(toggleButton);
                        }
                    }
                }
            }
            
            if (message.usernameMappings !== undefined) {
                cachedMappings = message.usernameMappings;
                
                const twitchName = getCurrentChannel();
                if (!twitchName) return;
                
                const newKickName = message.usernameMappings[twitchName] || twitchName;
                
                if (iframe && iframe.src.includes('player.kick.com')) {
                    const currentKickName = iframe.src.split('player.kick.com/')[1]?.split('?')[0];
                    if (currentKickName !== newKickName) {
                        cleanup();
                        currentChannel = null;
                        setTimeout(initializeKickOverlay, 100);
                    }
                } else if (twitchName) {
                    cleanup();
                    currentChannel = null;
                    setTimeout(initializeKickOverlay, 100);
                }
            }
        }
    });
})();