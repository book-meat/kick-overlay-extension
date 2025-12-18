(function() {
    let currentVolume = 0;
    let shouldBeMuted = true;

    function removeZControls() {
        const controls = document.querySelectorAll(".z-controls");
        controls.forEach(el => {
            el.remove();
        });
    }

    function getKickVideo() {
        return document.querySelector("video");
    }

    function setVideoVolume(volume) {
        const video = getKickVideo();
        if (video) {
            currentVolume = volume;
            shouldBeMuted = volume === 0;
            video.volume = volume;
            video.muted = volume === 0;
        }
    }

    function applyCurrentVolume() {
        const video = getKickVideo();
        if (video) {
            video.volume = currentVolume;
            video.muted = shouldBeMuted;
        }
    }

    removeZControls();

    const observer = new MutationObserver(() => {
        removeZControls();
    });

    observer.observe(document.body, {
        childList: true,
        subtree: true
    });

    setInterval(removeZControls, 500);

    window.addEventListener("message", (event) => {
        if (event.data && event.data.type === "setKickVolume") {
            setVideoVolume(event.data.volume);
        }
    });

    setInterval(() => {
        const video = getKickVideo();
        if (video) {
            if (video.volume !== currentVolume || video.muted !== shouldBeMuted) {
                applyCurrentVolume();
            }
        }
    }, 100);

    let videoInitialized = false;
    const initVideo = setInterval(() => {
        const video = getKickVideo();
        if (video && !videoInitialized) {
            video.volume = 0;
            video.muted = true;
            
            video.addEventListener('play', () => {
                if (video.volume > currentVolume) {
                    video.volume = currentVolume;
                }
                if (video.volume === 0 || shouldBeMuted) {
                    video.muted = true;
                }
            });
            
            video.addEventListener('volumechange', () => {
                if (video.volume > currentVolume) {
                    video.volume = currentVolume;
                }
                if (shouldBeMuted && !video.muted) {
                    video.muted = true;
                }
            });
            
            videoInitialized = true;
            clearInterval(initVideo);
        }
    }, 50);
})();

