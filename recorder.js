let mediaRecorder;
let chunks = [];

const preview = document.getElementById('preview');
const stopBtn = document.getElementById('stopBtn');
const recordScreenBtn = document.getElementById('recordScreenBtn');
const status = document.getElementById('status');
const usernameInput = document.getElementById('username');
const discordInput = document.getElementById('discordID');

recordScreenBtn.onclick = async () => {
  const username = usernameInput.value.trim();
  const discordID = discordInput.value.trim();

  if (!username || !discordID) {
    status.textContent = 'Please enter Roblox username and Discord ID!';
    return;
  }

  try {
    const screenStream = await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: false
    });

    let micStream;
    try {
      micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      console.warn("Microphone not captured");
      micStream = null;
    }

    const tracks = [...screenStream.getVideoTracks()];
    if (micStream) tracks.push(...micStream.getAudioTracks());
    const combinedStream = new MediaStream(tracks);

    preview.srcObject = combinedStream;

    chunks = [];
    mediaRecorder = new MediaRecorder(combinedStream, { mimeType: 'video/webm' });

    mediaRecorder.ondataavailable = e => chunks.push(e.data);

    mediaRecorder.onstop = async () => {
      combinedStream.getTracks().forEach(track => track.stop());

      const blob = new Blob(chunks, { type: 'video/webm' });
      const formData = new FormData();
      formData.append('video', blob, 'recording.webm');
      formData.append('username', username);
      formData.append('discordID', discordID);

      status.textContent = 'Uploading...';

      try {
        const response = await fetch('/upload', { method: 'POST', body: formData });
        if (response.ok) {
          const data = await response.json();
          if (data.discord === 'sent') {
            status.textContent = 'Evidence upload complete and submitted!';
          } else if (data.discord === 'too_large') {
            status.textContent = 'Upload complete locally. File too large for Discord.';
          } else {
            status.textContent = 'Upload complete locally. Discord upload failed.';
          }
        } else {
          status.textContent = 'Upload failed.';
        }
      } catch (err) {
        console.error(err);
        status.textContent = 'Upload error.';
      }
    };

    mediaRecorder.start();
    recordScreenBtn.disabled = true;
    stopBtn.disabled = false;
    status.textContent = 'Recording screen...';

  } catch (err) {
    console.error('Screen capture canceled or failed:', err);
    status.textContent = 'Recording canceled or failed.';
  }
};

stopBtn.onclick = () => {
  if (mediaRecorder && mediaRecorder.state === 'recording') {
    mediaRecorder.stop();
    recordScreenBtn.disabled = false;
    stopBtn.disabled = true;
  }
};
