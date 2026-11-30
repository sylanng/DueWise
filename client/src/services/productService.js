const PRODUCT_API_URL = 'https://dummyjson.com';

/**
 * Fetch products from DummyJSON.
 */
export const getProducts = async ({
  search = '',
  category = '',
  limit = 20,
  skip = 0,
} = {}) => {
  let endpoint = `${PRODUCT_API_URL}/products`;

  if (search.trim()) {
    endpoint = `${PRODUCT_API_URL}/products/search?q=${encodeURIComponent(search.trim())}`;
  } else if (category) {
    endpoint = `${PRODUCT_API_URL}/products/category/${encodeURIComponent(category)}`;
  }

  const separator = endpoint.includes('?') ? '&' : '?';
  endpoint += `${separator}limit=${limit}&skip=${skip}`;

  const response = await fetch(endpoint);

  if (!response.ok) {
    throw new Error('Unable to load products. Please try again.');
  }

  return response.json();
};

/**
 * Fetch all product categories.
 */
export const getProductCategories = async () => {
  const response = await fetch(`${PRODUCT_API_URL}/products/category-list`);

  if (!response.ok) {
    throw new Error('Unable to load product categories.');
  }

  return response.json();
};

/**
 * Fetch one product by its ID.
 */
export const getProductById = async (id) => {
  const response = await fetch(`${PRODUCT_API_URL}/products/${id}`);

  if (!response.ok) {
    throw new Error('Unable to load product details.');
  }

  return response.json();
};