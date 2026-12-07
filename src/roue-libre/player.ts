const audio = document.querySelector('audio')!
const button = document.querySelector<HTMLButtonElement>('.listen')!
const label = button.querySelector('span')!

function showPlaybackState() {
  const playing = !audio.paused && !audio.ended
  button.classList.toggle('playing', playing)
  label.textContent = playing ? 'Arrêter le son' : 'Écouter le cliquetis'
}

function showNativeControls() {
  button.hidden = true
  audio.hidden = false
}

if (audio.canPlayType('audio/mpeg')) {
  audio.hidden = true
  button.hidden = false
  for (const event of ['play', 'pause', 'ended']) {
    audio.addEventListener(event, showPlaybackState)
  }
  audio.addEventListener('error', showNativeControls)
  button.addEventListener('click', () => {
    if (audio.paused) {
      audio.currentTime = 0
      audio.play().catch(showNativeControls)
    } else {
      audio.pause()
    }
  })
  window.addEventListener('pagehide', () => audio.pause())
}
