export const release = (stream: MediaStream | undefined) => stream?.getTracks().forEach(track => track.stop())
