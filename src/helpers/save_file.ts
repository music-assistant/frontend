/**
 * Hand the browser a file to save, as a download.
 *
 * @param blob - The content of the file.
 * @param filename - The name the file is saved under.
 */
export const saveFile = (blob: Blob, filename: string) => {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
};
