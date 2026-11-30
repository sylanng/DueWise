
const allowedPriorities = ['High', 'Medium', 'Low'];

const allowedStatuses = [
  'Planning',
  'Added to Installments',
  'Purchased',
];

const allowedSources = ['manual', 'dummyjson'];

const allowedFields = [
  'itemName',
  'description',
  'estimatedPrice',
  'priority',
  'targetDate',
  'status',
  'source',
  'externalProductId',
  'imageUrl',
  'productCategory',
];

const validateWishlistItem = (data, isUpdate = false) => {
  const errors = [];

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return {
      valid: false,
      errors: ['Invalid Wishlist data.'],
    };
  }

  // Reject unsupported fields
  const unsupportedFields = Object.keys(data).filter(
    (field) => !allowedFields.includes(field)
  );

  if (unsupportedFields.length > 0) {
    errors.push(
      `Unsupported fields: ${unsupportedFields.join(', ')}`
    );
  }

  // Required fields when creating an item
  if (!isUpdate) {
    ['itemName', 'estimatedPrice', 'priority'].forEach((field) => {
      if (
        data[field] === undefined ||
        data[field] === null ||
        data[field] === ''
      ) {
        errors.push(`${field} is required.`);
      }
    });
  }

  // Validate item name
  if (
    data.itemName !== undefined &&
    (
      typeof data.itemName !== 'string' ||
      data.itemName.trim().length < 2 ||
      data.itemName.trim().length > 150
    )
  ) {
    errors.push('Item name must contain 2 to 150 characters.');
  }

  // Validate description
  if (
    data.description !== undefined &&
    (
      typeof data.description !== 'string' ||
      data.description.length > 1000
    )
  ) {
    errors.push('Description must be text with at most 1000 characters.');
  }

  // Validate estimated price
  if (data.estimatedPrice !== undefined) {
    if (
      typeof data.estimatedPrice !== 'number' ||
      !Number.isFinite(data.estimatedPrice) ||
      data.estimatedPrice <= 0 ||
      data.estimatedPrice > 10000000 ||
      Math.abs(
        data.estimatedPrice * 100 -
        Math.round(data.estimatedPrice * 100)
      ) > 0.000001
    ) {
      errors.push(
        'Estimated price must be a valid amount greater than zero, with at most 2 decimal places.'
      );
    }
  }

  // Validate priority
  if (
    data.priority !== undefined &&
    !allowedPriorities.includes(data.priority)
  ) {
    errors.push('Priority must be High, Medium, or Low.');
  }

  // Validate status
  if (
    data.status !== undefined &&
    !allowedStatuses.includes(data.status)
  ) {
    errors.push(
      'Status must be Planning, Added to Installments, or Purchased.'
    );
  }

  // Validate target date
  if (data.targetDate !== undefined && data.targetDate !== null &&
      data.targetDate !== '') {
    if (
      typeof data.targetDate !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(data.targetDate)
    ) {
      errors.push('Target date must use YYYY-MM-DD format.');
    } else {
      const parsedDate = new Date(
        `${data.targetDate}T00:00:00.000Z`
      );

      if (
        Number.isNaN(parsedDate.getTime()) ||
        parsedDate.toISOString().slice(0, 10) !== data.targetDate
      ) {
        errors.push('Please provide a valid target date.');
      }
    }
  }

  // Validate product source
  if (
    data.source !== undefined &&
    !allowedSources.includes(data.source)
  ) {
    errors.push('Source must be manual or dummyjson.');
  }

  // Validate external product ID
  if (
    data.externalProductId !== undefined &&
    (
      typeof data.externalProductId !== 'string' ||
      data.externalProductId.length > 100
    )
  ) {
    errors.push('Invalid external product ID.');
  }

  // Validate image URL
  if (data.imageUrl !== undefined) {
    try {
      const imageUrl = new URL(data.imageUrl);

      if (
        typeof data.imageUrl !== 'string' ||
        !['http:', 'https:'].includes(imageUrl.protocol)
      ) {
        errors.push('Image URL must use HTTP or HTTPS.');
      }
    } catch {
      errors.push('Please provide a valid image URL.');
    }
  }

  // Validate product category
  if (
    data.productCategory !== undefined &&
    (
      typeof data.productCategory !== 'string' ||
      data.productCategory.length > 100
    )
  ) {
    errors.push('Product category must be text with at most 100 characters.');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
};

module.exports = {
  validateWishlistItem,
};
