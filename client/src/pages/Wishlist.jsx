import { useEffect, useState } from 'react';
import { Heart } from 'lucide-react';
import DatePicker from 'react-datepicker';
import CustomDropdown from '../components/CustomDropdown';
import apiRequest from '../services/api';
import { getUsdToPhpRate } from '../services/currencyService';
import {
  getProducts,
  getProductCategories,
  getProductById,
} from '../services/productService';
import Footer from '../components/Footer';

function Wishlist({ onNavigate, onSimulatePurchase, onOpenInstallment }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [formErrors, setFormErrors] = useState({});

  // WISHLIST INSTALLMENT STATES
  const [installmentItem, setInstallmentItem] = useState(null);
  const [showInstallmentForm, setShowInstallmentForm] = useState(false);
  const [showInstallmentConfirm, setShowInstallmentConfirm] = useState(false);
  const [installmentSaving, setInstallmentSaving] = useState(false);
  const [installmentError, setInstallmentError] = useState('');

  const [installmentForm, setInstallmentForm] = useState({
    provider: '',
    totalPayments: '3',
    paymentFrequency: 'monthly',
    dueDate: '',
  });

  // SMART WISHLIST PRODUCT STATES
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [categoryImages, setCategoryImages] = useState({});
  const [productSearch, setProductSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [productLoading, setProductLoading] = useState(true);
  const [productError, setProductError] = useState('');
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [productDetailsLoading, setProductDetailsLoading] = useState(false);
  const [productSkip, setProductSkip] = useState(0);
  const [hasMoreProducts, setHasMoreProducts] = useState(true);

  // TOGGLE BETWEEN PRODUCT DISCOVERY AND SAVED WISHLIST
  const [showSavedWishlist, setShowSavedWishlist] = useState(false);
  const [savedWishlistTab, setSavedWishlistTab] = useState('active');
  const [savedWishlistSearch, setSavedWishlistSearch] = useState('');
  const [wishlistSortOrder, setWishlistSortOrder] = useState('az');

  // CURRENCY CONVERSION STATES
  const [exchangeRate, setExchangeRate] = useState(null);
  const [exchangeRateDate, setExchangeRateDate] = useState('');
  const [currencyLoading, setCurrencyLoading] = useState(true);
  const [currencyError, setCurrencyError] = useState('');

  const emptyForm = {
    itemName: '',
    description: '',
    estimatedPrice: '',
    priority: 'Medium',
    targetDate: '',
  };

  const [form, setForm] = useState(emptyForm);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [openPriorityDropdown, setOpenPriorityDropdown] = useState(null);
  const [pendingDeleteId, setPendingDeleteId] = useState(null);

  // OPEN FORM FOR A NEW ITEM
    const handleAdd = () => {
    setForm(emptyForm);
    setEditingId(null);
    setError('');
    setShowForm(true);
    };

    // HANDLE FORM INPUT CHANGES
    const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
        ...previous,
        [name]: value,
    }));
    };

    // CLOSE FORM
    const handleCancel = () => {
    setForm(emptyForm);
    setEditingId(null);
    setShowForm(false);
    };

    // EDIT EXISTING ITEM
    const handleEdit = (item) => {
    setForm({
        itemName: item.itemName || '',
        description: item.description || '',
        estimatedPrice: String(item.estimatedPrice ?? ''),
        priority: item.priority || 'Medium',
        targetDate: item.targetDate || '',
    });

    setEditingId(item.id);
    setError('');
    setShowForm(true);
    };

    // SAVE WISHLIST ITEM
    const handleSubmit = async (event) => {
    event.preventDefault();

    const wishlistData = {
        itemName: form.itemName.trim(),
        description: form.description.trim(),
        estimatedPrice: Number(form.estimatedPrice),
        priority: form.priority,
        targetDate: form.targetDate || null,
        status: editingId
            ? items.find((item) => item.id === editingId)?.status || 'Planning'
            : 'Planning',
        source: 'manual',
    };

    const newErrors = {};

    if (!wishlistData.itemName) {
    newErrors.itemName = 'Please enter an item name.';
    } else if (wishlistData.itemName.length < 2) {
    newErrors.itemName = 'Item name must contain at least 2 characters.';
    }

    if (!form.estimatedPrice.trim()) {
    newErrors.estimatedPrice = 'Please enter an estimated price.';
    } else if (
    !Number.isFinite(wishlistData.estimatedPrice) ||
    wishlistData.estimatedPrice <= 0 ||
    wishlistData.estimatedPrice > 10000000
    ) {
    newErrors.estimatedPrice = 'Enter a valid price between ₱0.01 and ₱10,000,000.';
    } else if (!/^\d+(\.\d{1,2})?$/.test(form.estimatedPrice.trim())) {
    newErrors.estimatedPrice = 'Price can have up to 2 decimal places.';
    }

    setFormErrors(newErrors);

    if (Object.keys(newErrors).length > 0) {
    return;
    }

    try {
        setSaving(true);
        setError('');

        if (editingId) {
        await apiRequest(`/api/wishlist/${editingId}`, {
            method: 'PUT',
            body: JSON.stringify(wishlistData),
        });
        } else {
        await apiRequest('/api/wishlist', {
            method: 'POST',
            body: JSON.stringify(wishlistData),
        });
        }

        await loadWishlist();
        handleCancel();
    } catch (err) {
        setError(err.message || 'Unable to save Wishlist item.');
    } finally {
        setSaving(false);
    }
    };

    // OPEN INSTALLMENT FORM FOR A WISHLIST ITEM
    const handleOpenInstallmentForm = (item) => {
      setInstallmentItem(item);

      setInstallmentForm({
        provider: '',
        totalPayments: '3',
        paymentFrequency: 'monthly',
        dueDate: '',
      });

      setShowInstallmentConfirm(false);
      setInstallmentError('');
      setShowInstallmentForm(true);
    };

    // SUBMIT WISHLIST INSTALLMENT FORM
    const handleSubmitInstallment = (event) => {
      event.preventDefault();

      if (!installmentItem) return;

      const totalPayments = Number(installmentForm.totalPayments);
      const totalAmount = Number(installmentItem.estimatedPrice);

      if (!installmentForm.provider.trim()) {
        setInstallmentError('Please enter your BNPL provider.');
        return;
      }

      if (!Number.isInteger(totalPayments) || totalPayments < 1 || totalPayments > 60) {
        setInstallmentError('Enter a payment count between 1 and 60.');
        return;
      }

      if (!installmentForm.dueDate) {
        setInstallmentError('Please select your first payment due date.');
        return;
      }

      if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
        setInstallmentError('Invalid Wishlist product price.');
        return;
      }

      setInstallmentError('');
      setShowInstallmentForm(false);
      setShowInstallmentConfirm(true);
    };

    // CONFIRM AND CREATE WISHLIST INSTALLMENT
    const handleConfirmInstallment = async () => {
      if (!installmentItem) return;

      const totalAmount = Number(installmentItem.estimatedPrice);
      const totalPayments = Number(installmentForm.totalPayments);

      const amountPerPayment =
        Math.ceil((totalAmount / totalPayments) * 100) / 100;

      const installmentData = {
        wishlistItemId: installmentItem.id,
        provider: installmentForm.provider.trim(),
        description: installmentItem.itemName,
        totalAmount,
        amountPerPayment,
        totalPayments,
        paymentFrequency: installmentForm.paymentFrequency,
        dueDate: installmentForm.dueDate,
      };

      try {
        setInstallmentSaving(true);
        setInstallmentError('');

        await apiRequest('/api/installments/from-wishlist', {
          method: 'POST',
          body: JSON.stringify(installmentData),
        });

        await loadWishlist();

        setShowInstallmentConfirm(false);
        setInstallmentItem(null);
        setShowSavedWishlist(true);
      } catch (err) {
        await loadWishlist();
        setInstallmentError(err.message || 'Unable to create installment.');
      } finally {
        setInstallmentSaving(false);
      }
    };

    // MARK ITEM AS PURCHASED
    const handleUpdateStatus = async (id, status) => {
      try {
          setError('');

          await apiRequest(`/api/wishlist/${id}`, {
              method: 'PUT',
              body: JSON.stringify({ status }),
          });

          await loadWishlist();
      } catch (err) {
          setError(err.message || 'Unable to update Wishlist status.');
      }
    };

    const handleUpdatePriority = async (id, priority) => {
      try {
        setError('');

        await apiRequest(`/api/wishlist/${id}`, {
          method: 'PUT',
          body: JSON.stringify({ priority }),
        });

        await loadWishlist();
      } catch (err) {
        setError(err.message || 'Unable to update Wishlist priority.');
      }
    };

    // DELETE WISHLIST ITEM
    const handleDelete = async () => {
      if (!pendingDeleteId) return;

      try {
        setError('');

        await apiRequest(`/api/wishlist/${pendingDeleteId}`, {
          method: 'DELETE',
        });

        setPendingDeleteId(null);
        await loadWishlist();
      } catch (err) {
        setError(err.message || 'Unable to delete Wishlist item.');
      }
    };

    // Open a product and load its full details
    const handleProductSelect = async (productId) => {
      try {
        setProductDetailsLoading(true);
        setSelectedProduct(null);

        const product = await getProductById(productId);
        setSelectedProduct(product);
      } catch (err) {
        setProductError(err.message || 'Unable to load product details.');
      } finally {
        setProductDetailsLoading(false);
      }
    };

  // SAVE DUMMYJSON PRODUCT TO WISHLIST
  const handleSaveProduct = async (
    product = selectedProduct,
    closeDetails = true
  ) => {
      if (!product || !exchangeRate) {
      setError('Product price is currently unavailable.');
      return;
    }

    const alreadySaved = items.some(
      (item) =>
        item.source === 'dummyjson' &&
        String(item.externalProductId) === String(product.id)
    );

    if (alreadySaved) {
      setError('This product is already in your Wishlist.');
      return;
    }

    const wishlistData = {
      itemName: product.title,
      description: product.description,
      estimatedPrice: Number(
        (product.price * exchangeRate).toFixed(2)
      ),
      priority: 'Medium',
      status: 'Planning',
      source: 'dummyjson',
      externalProductId: String(product.id),
      imageUrl: product.thumbnail,
      productCategory: product.category,
    };

    try {
      setSaving(true);
      setError('');

      await apiRequest('/api/wishlist', {
        method: 'POST',
        body: JSON.stringify(wishlistData),
      });

      await loadWishlist();
      if (closeDetails) {
        setSelectedProduct(null);
      }
    } catch (err) {
      setError(err.message || 'Unable to add product to Wishlist.');
    } finally {
      setSaving(false);
    }
  };

  // LOAD WISHLIST ITEMS
  const loadWishlist = async () => {
    try {
      setLoading(true);
      setError('');

      const response = await apiRequest('/api/wishlist');

      setItems(response.data || []);
    } catch (err) {
      setError(err.message || 'Unable to load Wishlist items.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWishlist();
  }, []);

  // Load product categories and representative images
  useEffect(() => {
    let cancelled = false;

    const loadCategories = async () => {
      try {
        const data = await getProductCategories();

        if (cancelled) return;

        setCategories(data);

        const imageEntries = await Promise.all(
          data.map(async (category) => {
            try {
              const result = await getProducts({
                category,
                limit: 1,
                skip: 0,
              });

              return [category, result.products?.[0]?.thumbnail || ''];
            } catch {
              return [category, ''];
            }
          })
        );

        if (!cancelled) {
          setCategoryImages(Object.fromEntries(imageEntries));
        }
      } catch (err) {
        if (!cancelled) {
          setProductError(err.message || 'Unable to load product categories.');
        }
      }
    };

    loadCategories();

    return () => {
      cancelled = true;
    };
  }, []);

  // Load the latest USD to PHP exchange rate
  useEffect(() => {
    const loadExchangeRate = async () => {
      try {
        setCurrencyLoading(true);
        setCurrencyError('');

        const data = await getUsdToPhpRate();

        setExchangeRate(data.rate);
        setExchangeRateDate(data.date);
      } catch (err) {
        setCurrencyError(
          err.message || 'Unable to load the exchange rate.'
        );
      } finally {
        setCurrencyLoading(false);
      }
    };

    loadExchangeRate();
  }, []);

  // Load products from DummyJSON
  useEffect(() => {
    let cancelled = false;

    const loadProducts = async () => {
      if (!selectedCategory) {
        setProducts([]);
        setProductLoading(false);
        setHasMoreProducts(false);
        return;
      }
      try {
        setProductLoading(true);
        setProductError('');

        const data = await getProducts({
          search: productSearch,
          category: selectedCategory,
          limit: 20,
          skip: productSkip,
        });

        if (!cancelled) {
          setProducts((previousProducts) =>
            productSkip === 0
              ? data.products
              : [...previousProducts, ...data.products]
          );

          setHasMoreProducts(
            productSkip + data.products.length < data.total
          );
        }
      } catch (err) {
        if (!cancelled) {
          setProductError(err.message || 'Unable to load products.');
        }
      } finally {
        if (!cancelled) {
          setProductLoading(false);
        }
      }
    };

    const delay = setTimeout(loadProducts, productSearch ? 400 : 0);

    return () => {
      cancelled = true;
      clearTimeout(delay);
    };
  }, [productSearch, selectedCategory, productSkip]);

  const isProductSaved = (productId) => {
    return items.some(
      (item) =>
        item.source === 'dummyjson' &&
        String(item.externalProductId) === String(productId)
    );
  };

  const filteredWishlistItems = items.filter((item) => {
  let matchesTab = false;

  if (savedWishlistTab === 'active') {
    matchesTab = item.status === 'Planning' || !item.status;
  } else if (savedWishlistTab === 'history') {
    matchesTab = item.status === 'Added to Installments';
  } else if (savedWishlistTab === 'achieved') {
    matchesTab = item.status === 'Purchased';
  }

  const matchesSearch =
    `${item.itemName || ''} ${item.description || ''}`
      .toLowerCase()
      .includes(savedWishlistSearch.trim().toLowerCase());

  return matchesTab && matchesSearch;
});

const sortedWishlistItems = [...filteredWishlistItems].sort((a, b) => {
  const nameA = (a.itemName || '').toLowerCase();
  const nameB = (b.itemName || '').toLowerCase();

  const dateA = new Date(
    `${String(a.targetDate || '').slice(0, 10)}T00:00:00`
  ).getTime();

  const dateB = new Date(
    `${String(b.targetDate || '').slice(0, 10)}T00:00:00`
  ).getTime();

  if (wishlistSortOrder === 'az') {
    return nameA.localeCompare(nameB);
  }

  if (wishlistSortOrder === 'za') {
    return nameB.localeCompare(nameA);
  }

  if (wishlistSortOrder === 'oldest') {
    return (Number.isNaN(dateA) ? Infinity : dateA) -
      (Number.isNaN(dateB) ? Infinity : dateB);
  }

  if (wishlistSortOrder === 'newest') {
    return (Number.isNaN(dateB) ? -Infinity : dateB) -
      (Number.isNaN(dateA) ? -Infinity : dateA);
  }

  return 0;
});

  return (
    <div className="wishlist-page">
        <div className="module-heading">
          {!showSavedWishlist && (
            <div>
              <h2>Discover Products</h2>
              <p>Explore products and save the ones you want to your Wishlist.</p>
            </div>
          )}

          <button
            type="button"
            className={showSavedWishlist ? "wishlist-back-button" : "wishlist-count"}
            onClick={() => setShowSavedWishlist((previous) => !previous)}
          >
            {showSavedWishlist ? (
              <span>← Back to Discover</span>
            ) : (
              <>
                <span>♡ Wishlist</span>
                <strong>{items.length}</strong>
              </>
            )}
          </button>
        </div>

        {!showSavedWishlist && (
        <>
        {selectedCategory && (
          <div className="wishlist-search">
            <input
              type="text"
              value={productSearch}
              onChange={(event) => {
                setProductSearch(event.target.value);
                setProductSkip(0);
              }}
              placeholder="Search for products..."
              aria-label="Search products"
            />
          </div>
        )}

        {!selectedCategory ? (
          <div className="wishlist-category-grid">
            {categories.map((category) => (
              <button
                type="button"
                key={category}
                className="wishlist-category-card"
                onClick={() => {
                  setSelectedCategory(category);
                  setProductSearch('');
                  setProductSkip(0);
                  setHasMoreProducts(true);
                }}
              >
                {categoryImages[category] ? (
                  <img
                    src={categoryImages[category]}
                    alt={category.replaceAll('-', ' ')}
                  />
                ) : (
                  <div className="wishlist-category-image-placeholder">
                    Loading image...
                  </div>
                )}

                <span>
                  {category
                    .split('-')
                    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
                    .join(' ')}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div className="wishlist-selected-category">
            <button
              type="button"
              className="wishlist-back-button"
              onClick={() => {
                setSelectedCategory('');
                setProductSearch('');
                setProductSkip(0);
              }}
            >
              ← Back to Categories
            </button>

            <h3>
              {selectedCategory
                .split('-')
                .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
                .join(' ')}
            </h3>
          </div>
        )}

        {/* DUMMYJSON PRODUCT CATALOG */}
        {selectedCategory && (
        <>
        {productError && (
          <div className="error-message" role="alert">
            {productError}
          </div>
        )}

        {productLoading ? (
          <p>Loading products...</p>
        ) : products.length === 0 ? (
          <p>No products found. Try another search or category.</p>
        ) : (
          <div className="wishlist-product-grid">
            {products.map((product) => (
              <div className="wishlist-product-card" key={product.id}>
                <button
                  type="button"
                  className={`wishlist-heart-button ${
                    isProductSaved(product.id) ? 'saved' : ''
                  }`}
                  onClick={() => {
                    if (!isProductSaved(product.id)) {
                      handleSaveProduct(product, false);
                    }
                  }}
                  disabled={isProductSaved(product.id) || saving}
                  aria-label={
                    isProductSaved(product.id)
                      ? 'Already in Wishlist'
                      : 'Add to Wishlist'
                  }
                  title={
                    isProductSaved(product.id)
                      ? 'Already in Wishlist'
                      : 'Add to Wishlist'
                  }
                >
                  <Heart
                    size={21}
                    fill={isProductSaved(product.id) ? 'currentColor' : 'none'}
                  />
                </button>

                <img
                  src={product.thumbnail}
                  alt={product.title}
                  className="wishlist-product-image"
                />

                <div className="wishlist-product-details">
                  <h3>{product.title}</h3>
                  <p>{product.category}</p>

                  <p className="wishlist-product-price">
                    {currencyLoading
                      ? 'Loading price...'
                      : exchangeRate
                        ? `₱${(product.price * exchangeRate).toLocaleString('en-PH', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}`
                        : 'Price unavailable'}
                  </p>

                  <button
                    type="button"
                    className="primary-button wishlist-simulate-button"
                    onClick={() => handleProductSelect(product.id)}
                  >
                    View Details
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        </>
        )}
        </>
        )}

        {/* PRODUCT DETAILS LOADING */}
        {productDetailsLoading && (
          <div className="installment-modal-overlay">
            <div className="installment-modal">
              <p>Loading product details...</p>
            </div>
          </div>
        )}

        {/* PRODUCT DETAILS MODAL */}
        {selectedProduct && (
          <div className="installment-modal-overlay">
            <div className="installment-modal">
              <div className="installment-modal-header">
                <h3>Product Details</h3>

                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setSelectedProduct(null)}
                >
                  Close
                </button>
              </div>

              <div className="wishlist-product-modal-content">
                <img
                  src={selectedProduct.thumbnail}
                  alt={selectedProduct.title}
                  className="wishlist-product-modal-image"
                />

                <div>
                  <h2>{selectedProduct.title}</h2>
                  <p className="wishlist-product-price">
                    {currencyLoading
                      ? 'Loading price...'
                      : exchangeRate
                        ? `₱${(selectedProduct.price * exchangeRate).toLocaleString('en-PH', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}`
                        : 'Price unavailable'}
                  </p>
                  <p><strong>Category:</strong> {selectedProduct.category}</p>
                  <p><strong>Brand:</strong> {selectedProduct.brand || 'Not specified'}</p>
                  <p><strong>Description:</strong> {selectedProduct.description}</p>
                  <p><strong>Rating:</strong> {selectedProduct.rating} / 5</p>
                  <p><strong>Available Stock:</strong> {selectedProduct.stock}</p>
                </div>
              </div>

              <div className="wishlist-modal-actions">
                {items.some(
                  (item) =>
                    item.source === 'dummyjson' &&
                    String(item.externalProductId) === String(selectedProduct.id)
                ) ? (
                  <button type="button" className="secondary-button" disabled>
                    Already in Wishlist
                  </button>
                ) : (
                  <button
                    type="button"
                    className="primary-button wishlist-installment-button"
                    onClick={() => handleSaveProduct()}
                    disabled={saving || currencyLoading || !exchangeRate}
                  >
                    {saving ? 'Saving...' : '♡ Add to Wishlist'}
                  </button>
                )}
              </div>

            </div>
          </div>
        )}

        {loading && <p>Loading Wishlist...</p>}

        {showForm && (
        <div className="installment-modal-overlay">
          <div className="installment-modal">
            <div className="installment-modal-header">
              <h3>{editingId ? 'Edit Wishlist Item' : 'Add Wishlist Item'}</h3>
              <button
                type="button"
                className="secondary-button"
                onClick={handleCancel}
              >
                Close
              </button>
            </div>

            <form onSubmit={handleSubmit} noValidate>
              <div className="form-grid">
                <div>
                  <label htmlFor="itemName">Item Name</label>
                  <input
                    id="itemName"
                    name="itemName"
                    type="text"
                    value={form.itemName}
                    onChange={handleChange}
                    placeholder="e.g. New laptop"
                    required
                    maxLength={150}
                  />
                </div>

                <div>
                  <label htmlFor="estimatedPrice">Estimated Price (₱)</label>
                  <input
                    id="estimatedPrice"
                    name="estimatedPrice"
                    type="number"
                    value={form.estimatedPrice}
                    onChange={handleChange}
                    placeholder="e.g. 25000"
                    min="0.01"
                    max="10000000"
                    step="0.01"
                    required
                  />
                </div>

                <div>
                  <label htmlFor="priority">Priority</label>
                  <select
                    id="priority"
                    name="priority"
                    value={form.priority}
                    onChange={handleChange}
                  >
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="targetDate">Target Date (Optional)</label>
                  <input
                    id="targetDate"
                    name="targetDate"
                    type="date"
                    value={form.targetDate}
                    onChange={handleChange}
                  />
                </div>

                <div>
                  <label htmlFor="description">Description (Optional)</label>
                  <textarea
                    id="description"
                    name="description"
                    value={form.description}
                    onChange={handleChange}
                    placeholder="Add notes about this item..."
                    maxLength={1000}
                    rows={3}
                  />
                </div>
              </div>

              <div className="form-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={handleCancel}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="primary-button wishlist-history-button"
                  disabled={saving}
                >
                  {saving ? 'Saving...' : editingId ? 'Update Item' : 'Save Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* WISHLIST INSTALLMENT FORM MODAL */}
      {showInstallmentForm && installmentItem && (
        <div className="installment-modal-overlay">
          <div className="installment-modal">
            <div className="installment-modal-header">
              <h3>Add to Installments</h3>

              <button
                type="button"
                className="secondary-button"
                onClick={() => setShowInstallmentForm(false)}
                disabled={installmentSaving}
              >
                Close
              </button>
            </div>

            <div className="wishlist-installment-product">
              <h3>{installmentItem.itemName}</h3>
              <p>
                Product Price: <strong>
                  ₱{Number(installmentItem.estimatedPrice).toLocaleString('en-PH', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </strong>
              </p>
            </div>

            <form onSubmit={handleSubmitInstallment} noValidate>
              <div className="form-grid wishlist-installment-form-grid">
                {/* BNPL PROVIDER */}
                <div className="wishlist-installment-field">
                  <label htmlFor="installmentProvider">BNPL Provider</label>

                  <input
                    id="installmentProvider"
                    type="text"
                    value={installmentForm.provider}
                    onChange={(event) =>
                      setInstallmentForm((previous) => ({
                        ...previous,
                        provider: event.target.value,
                      }))
                    }
                    placeholder="e.g. BillEase, Atome"
                    required
                  />
                </div>

                {/* NUMBER OF PAYMENTS */}
                <div className="wishlist-installment-field">
                  <label htmlFor="totalPayments">Number of Payments</label>

                  <input
                    id="totalPayments"
                    type="number"
                    min="1"
                    max="60"
                    step="1"
                    value={installmentForm.totalPayments}
                    onChange={(event) =>
                      setInstallmentForm((previous) => ({
                        ...previous,
                        totalPayments: event.target.value,
                      }))
                    }
                    required
                  />
                </div>
                
                {/* PAYMENT FREQUENCY */}
                <div className="wishlist-installment-field">
                  <label>Payment Frequency</label>

                  <CustomDropdown
                    value={installmentForm.paymentFrequency}
                    options={[
                      { value: 'weekly', label: 'Weekly' },
                      { value: 'biweekly', label: 'Every 2 Weeks' },
                      { value: 'monthly', label: 'Monthly' },
                    ]}
                    onChange={(value) =>
                      setInstallmentForm((previous) => ({
                        ...previous,
                        paymentFrequency: value,
                      }))
                    }
                  />
                </div>
                
                {/* FIRST PAYMENT DUE DATE */}
                <div className="wishlist-installment-field">
                  <label htmlFor="installmentDueDate">
                    First Payment Due Date
                  </label>

                  <DatePicker
                    id="installmentDueDate"
                    selected={
                      installmentForm.dueDate
                        ? new Date(`${installmentForm.dueDate}T00:00:00`)
                        : null
                    }
                    onChange={(date) => {
                      if (!date) {
                        setInstallmentForm((previous) => ({
                          ...previous,
                          dueDate: '',
                        }));
                        return;
                      }

                      const year = date.getFullYear();
                      const month = String(date.getMonth() + 1).padStart(2, '0');
                      const day = String(date.getDate()).padStart(2, '0');

                      setInstallmentForm((previous) => ({
                        ...previous,
                        dueDate: `${year}-${month}-${day}`,
                      }));
                    }}
                    dateFormat="MM/dd/yyyy"
                    placeholderText="Select first payment date"
                    className="duewise-datepicker"
                    calendarClassName="duewise-calendar"
                    showPopperArrow={false}
                    required
                  />
                </div>
              </div>

              {installmentError && (
                <p className="error-message" role="alert">
                  {installmentError}
                </p>
              )}

              <div className="form-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setShowInstallmentForm(false)}
                  disabled={installmentSaving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="primary-button"
                  disabled={installmentSaving}
                >
                  Continue
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CONFIRM WISHLIST INSTALLMENT */}
      {showInstallmentConfirm && installmentItem && (
        <div className="installment-modal-overlay">
          <div className="installment-modal">
            <div className="installment-modal-header">
              <h3>Confirm Installment</h3>
            </div>

            <div className="wishlist-installment-confirm-details">
              <h3>{installmentItem.itemName}</h3>

              <div>
                <span>Total Product Price</span>
                <strong>
                  ₱{Number(installmentItem.estimatedPrice).toLocaleString('en-PH', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </strong>
              </div>

              <div>
                <span>BNPL Provider</span>
                <strong>{installmentForm.provider}</strong>
              </div>

              <div>
                <span>Number of Payments</span>
                <strong>{installmentForm.totalPayments}</strong>
              </div>

              <div>
                <span>Estimated Payment Per Schedule</span>
                <strong>
                  ₱{(
                    Math.ceil(
                      (Number(installmentItem.estimatedPrice) /
                        Number(installmentForm.totalPayments)) * 100
                    ) / 100
                  ).toLocaleString('en-PH', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </strong>
              </div>

              <div>
                <span>Payment Frequency</span>
                <strong>
                  {installmentForm.paymentFrequency === 'biweekly'
                    ? 'Every 2 Weeks'
                    : installmentForm.paymentFrequency.charAt(0).toUpperCase() +
                      installmentForm.paymentFrequency.slice(1)}
                </strong>
              </div>

              <div>
                <span>First Payment Due</span>
                <strong>{installmentForm.dueDate}</strong>
              </div>
            </div>

            {installmentError && (
              <p className="error-message" role="alert">
                {installmentError}
              </p>
            )}

            <p>
              Please review your installment details. Confirming will add
              this installment to your DueWise records.
            </p>

            <div className="form-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => {
                  setShowInstallmentConfirm(false);
                  setShowInstallmentForm(true);
                }}
                disabled={installmentSaving}
              >
                Back
              </button>

              <button
                type="button"
                className="primary-button"
                onClick={handleConfirmInstallment}
                disabled={installmentSaving}
              >
                {installmentSaving ? 'Saving...' : 'Confirm Installment'}
              </button>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="error-message" role="alert">
          {error}
          <button onClick={loadWishlist} disabled={loading}>
            Retry
          </button>
        </div>
      )}

      {showSavedWishlist && !loading && !error && (
      <>
      <div className="wishlist-saved-heading">
        <h2>My Wishlist</h2>
        <p>{items.length} saved product(s)</p>
      </div>

      <div className="wishlist-tabs">
        <button
          type="button"
          className={savedWishlistTab === 'active' ? 'active' : ''}
          onClick={() => setSavedWishlistTab('active')}
        >
          Active Wishlist
        </button>

        <button
          type="button"
          className={savedWishlistTab === 'history' ? 'active' : ''}
          onClick={() => setSavedWishlistTab('history')}
        >
          Wishlist History
        </button>

        <button
          type="button"
          className={savedWishlistTab === 'achieved' ? 'active' : ''}
          onClick={() => setSavedWishlistTab('achieved')}
        >
          Wish Achieved
        </button>
      </div>
      {/* ROW 1: SEARCH SAVED WISHLIST */}
<div className="wishlist-toolbar">
  <input
    type="search"
    value={savedWishlistSearch}
    onChange={(e) => setSavedWishlistSearch(e.target.value)}
    placeholder="Search your wishlist..."
  />

  <CustomDropdown
    value={wishlistSortOrder}
    onChange={setWishlistSortOrder}
    options={[
      { label: 'A–Z', value: 'az' },
      { label: 'Z–A', value: 'za' },
      { label: 'Oldest to Newest', value: 'oldest' },
      { label: 'Newest to Oldest', value: 'newest' },
    ]}
  />
</div>
      <div className="wishlist-list">
        {filteredWishlistItems.length === 0 ? (
          <p className="wishlist-empty-state">
            {savedWishlistTab === 'active' &&
              'No active wishes yet. Explore products and add something you love!'}

            {savedWishlistTab === 'history' &&
              'No wishlist history yet. Products added to installments will appear here.'}

            {savedWishlistTab === 'achieved' &&
              'No achieved wishes yet. Complete your installment payments to see your achievements here!'}
          </p>
        ) : (
        sortedWishlistItems.map((item) => (
            <div className="wishlist-card" key={item.id}>
            <div className="wishlist-card-details">
              {item.imageUrl && (
                <img
                  src={item.imageUrl}
                  alt={item.itemName}
                  className="wishlist-saved-product-image"
                />
              )}
                <h3>{item.itemName}</h3>

                {item.productCategory && (
                  <p className="wishlist-product-category">
                    Category: {item.productCategory}
                  </p>
                )}

                {item.description && <p>{item.description}</p>}

                <div className="wishlist-product-info">
                <div className="wishlist-price">
                  <span>Estimated Price</span>
                  <strong>
                    {'₱'}
                    {Number(item.estimatedPrice).toLocaleString('en-PH', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </strong>
                </div>

                <div className="wishlist-badges">
                  <span className={`wishlist-priority-badge priority-${(item.priority || 'Medium').toLowerCase()}`}>
                    {item.priority || 'Medium'} Priority
                  </span>

                  <span className={`wishlist-status-badge ${item.status === 'Purchased' ? 'achieved' : 'planning'}`}>
                    {item.status === 'Purchased'
                      ? 'Wish Achieved'
                      : item.status || 'Planning'}
                  </span>
                </div>

                {item.targetDate && (
                  <p className="wishlist-target-date">
                    Target Date: {item.targetDate}
                  </p>
                )}
              </div>
            </div>

            <div className="wishlist-card-actions">
              {savedWishlistTab === 'active' && (
                <>
                  <button
                    type="button"
                    className="primary-button"
                    onClick={() =>
                      onSimulatePurchase({
                        wishlistItemId: item.id,
                        purchaseName: item.itemName,
                        purchaseAmount: Number(item.estimatedPrice),
                      })
                    }
                  >
                    Simulate Purchase
                  </button>

                  <button
                    type="button"
                    className="primary-button"
                    onClick={() => handleOpenInstallmentForm(item)}
                  >
                    Add to Installments
                  </button>

                  <div className="wishlist-priority-dropdown-wrapper">
                    <button
                      type="button"
                      className={`wishlist-priority-dropdown priority-${(item.priority || 'Medium').toLowerCase()}`}
                      onClick={() =>
                        setOpenPriorityDropdown(
                          openPriorityDropdown === item.id ? null : item.id
                        )
                      }
                    >
                      <span>{item.priority || 'Medium'} Priority</span>
                      <span className="dropdown-arrow"></span>
                    </button>

                    {openPriorityDropdown === item.id && (
                      <div className="wishlist-priority-dropdown-menu">
                        {['High', 'Medium', 'Low'].map((priority) => (
                          <button
                            type="button"
                            key={priority}
                            className={`wishlist-priority-option priority-${priority.toLowerCase()}`}
                            onClick={() => {
                              handleUpdatePriority(item.id, priority);
                              setOpenPriorityDropdown(null);
                            }}
                          >
                            {priority} Priority
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    className="delete-button wishlist-delete-button"
                    onClick={() => setPendingDeleteId(item.id)}
                  >
                    Remove from Wishlist
                  </button>
                </>
              )}

              {savedWishlistTab === 'history' && item.installmentId && (
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => onOpenInstallment(item.installmentId)}
                >
                  Go to Installment to Pay
                </button>
              )}
            </div>
            </div>
        ))
        )}
      </div>
      </>
    )}
          {pendingDeleteId && (
        <div
          className="delete-confirm-overlay"
          onClick={() => setPendingDeleteId(null)}
        >
          <div
            className="delete-confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="wishlist-delete-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="delete-confirm-icon">
              <span style={{ fontSize: '28px', fontWeight: 800 }}>!</span>
            </div>

            <h2 id="wishlist-delete-title">Delete Wishlist Item?</h2>

            <p>
              Are you sure you want to delete this Wishlist item?
              This action cannot be undone.
            </p>

            <div className="delete-confirm-actions">
              <button
                type="button"
                className="delete-confirm-cancel"
                onClick={() => setPendingDeleteId(null)}
              >
                Cancel
              </button>

              <button
                type="button"
                className="delete-confirm-submit"
                onClick={handleDelete}
              >
                Yes, Remove
              </button>
            </div>
          </div>
        </div>
      )}
      <Footer />
    </div>
  );
}

export default Wishlist;