export const confirmDelete = (itemName) =>
  new Promise((resolve) => {
    window.dispatchEvent(new CustomEvent('confirm-delete-request', {
      detail: { itemName, resolve },
    }));
  });
