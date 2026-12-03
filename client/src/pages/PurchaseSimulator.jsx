
import { useEffect, useState } from 'react';
import DatePicker from 'react-datepicker';
import apiRequest from '../services/api';
import CustomDropdown from '../components/CustomDropdown';
import Footer from '../components/Footer';

function PurchaseSimulator({ wishlistProduct, onInstallmentCreated, }) {
  const [currentProjectedBalance, setCurrentProjectedBalance] = useState(0);
  const [reserveLimit, setReserveLimit] = useState(2000);
  const [loading, setLoading] = useState(true);
  const [simulationLoading, setSimulationLoading] = useState(false);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  const [provider, setProvider] = useState('');
  const [savingInstallment, setSavingInstallment] = useState(false);
  const [installmentError, setInstallmentError] = useState('');

  const [form, setForm] = useState({
    purchaseName: '',
    purchaseAmount: '',
    installmentCount: '',
    firstDueDate: '',
  });

  const [result, setResult] = useState(null);
  const [paymentFrequency, setPaymentFrequency] = useState('monthly');
  const [showResultsModal, setShowResultsModal] = useState(false);
  const [modalStep, setModalStep] = useState('results');

  useEffect(() => {
    if (!wishlistProduct) return;

    setForm((previous) => ({
      ...previous,
      purchaseName: wishlistProduct.purchaseName,
      purchaseAmount: String(wishlistProduct.purchaseAmount),
    }));

    setProvider('');
    setInstallmentError('');
    setFieldErrors({});
    setResult(null);
    setShowResultsModal(false);
    setModalStep('results');
  }, [wishlistProduct]);

  const formatCurrency = (amount) =>
    new Intl.NumberFormat('en-PH', {
      style: 'currency',
      currency: 'PHP',
    }).format(amount);

  const loadFinancialData = async () => {
    try {
      setLoading(true);
      setError('');
      setLoadError('');

      const response = await apiRequest('/api/projection');
      const projection = response.data;

      if (!projection?.summary) {
        throw new Error('Financial projection data is incomplete.');
      }

      setCurrentProjectedBalance(Number(projection.summary.projectedBalance) || 0);
      setReserveLimit(Number(projection.summary.reserveLimit) || 0);
    } catch (err) {
      console.error('Purchase Simulator Error:', err);
      const message = err.message || 'Unable to load your financial information.';
      setError(message);
      setLoadError(message);
    } finally {
      setLoading(false);
    }
  };

useEffect(() => {
  loadFinancialData();
}, []);

  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));

    setFieldErrors((previous) => ({
      ...previous,
      [name]: '',
    }));

    setResult(null);
  };

  const handleFirstDueDateChange = (date) => {
    if (!date) {
      setForm((previous) => ({
        ...previous,
        firstDueDate: '',
      }));

      setFieldErrors((previous) => ({
        ...previous,
        firstDueDate: '',
      }));

      setResult(null);
      return;
    }

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    setForm((previous) => ({
      ...previous,
      firstDueDate: `${year}-${month}-${day}`,
    }));

    setFieldErrors((previous) => ({
      ...previous,
      firstDueDate: '',
    }));

    setResult(null);
  };

  
const handleSimulation = async (event) => {
  event.preventDefault();

  const errors = {};
  const purchaseAmount = Number(form.purchaseAmount);
  const installmentCount = Number(form.installmentCount);

  if (!form.purchaseName.trim()) {
    errors.purchaseName = 'Please enter a purchase name.';
  } else if (form.purchaseName.trim().length < 2 || form.purchaseName.trim().length > 100) {
    errors.purchaseName = 'Purchase name must contain 2 to 100 characters.';
  }

  if (form.purchaseAmount.trim() === '') {
    errors.purchaseAmount = 'Please enter the purchase amount.';
  } else if (!Number.isFinite(purchaseAmount) || purchaseAmount <= 0 || purchaseAmount > 10000000) {
    errors.purchaseAmount = 'Purchase amount must be greater than ₱0 and no more than ₱10,000,000.';
  } else if (Math.round(purchaseAmount * 100) !== purchaseAmount * 100) {
    errors.purchaseAmount = 'Please enter no more than 2 decimal places.';
  }

  if (!form.installmentCount.trim()) {
    errors.installmentCount = 'Please enter the number of installments.';
  } else if (!Number.isInteger(installmentCount) || installmentCount < 1 || installmentCount > 60) {
    errors.installmentCount = 'Enter between 1 and 60 installments.';
  }

  if (!form.firstDueDate) {
    errors.firstDueDate = 'Please select the first payment due date.';
  } else if (Number.isNaN(new Date(`${form.firstDueDate}T00:00:00`).getTime())) {
    errors.firstDueDate = 'Please select a valid payment due date.';
  } else {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const selectedDate = new Date(`${form.firstDueDate}T00:00:00`);
    if (selectedDate < today) {
      errors.firstDueDate = 'The first payment date cannot be in the past.';
    }
  }

  setFieldErrors(errors);
  if (Object.keys(errors).length > 0) return;

  try {
    setSimulationLoading(true);
    setError('');

    const response = await apiRequest('/api/projection/simulate', {
      method: 'POST',
      body: JSON.stringify({
        purchaseName: form.purchaseName.trim(),
        purchaseAmount,
        installmentCount,
        paymentFrequency,
        firstDueDate: form.firstDueDate,
      }),
    });

    setResult(response.data);
    setModalStep('results');
    setShowResultsModal(true);
  } catch (simulationError) {
    console.error('Purchase simulation failed:', simulationError);
    setError(simulationError.message || 'Unable to calculate this purchase scenario.');
  } finally {
    setSimulationLoading(false);
  }
};

const handleCreateInstallment = async () => {
  if (!wishlistProduct?.wishlistItemId) {
    setInstallmentError(
      'This purchase is not linked to a Wishlist item.'
    );
    return;
  }

  if (
    !result ||
    Number(result.lowestProjectedBalance) < Number(result.reserveLimit)
  ) {
    setInstallmentError(
      'Only purchases that maintain your minimum reserve limit can be saved.'
    );
    return;
  }

  if (!provider.trim()) {
    setInstallmentError('Please enter your BNPL provider.');
    return;
  }

  const totalAmount = Number(result.purchaseAmount);
  const totalPayments = Number(result.installmentCount);

  const amountPerPayment =
    Math.ceil((totalAmount / totalPayments) * 100) / 100;

  try {
    setSavingInstallment(true);
    setInstallmentError('');

    const response = await apiRequest(
      '/api/installments/from-wishlist',
      {
        method: 'POST',
        body: JSON.stringify({
          wishlistItemId: wishlistProduct.wishlistItemId,
          provider: provider.trim(),
          description: form.purchaseName.trim(),
          totalAmount,
          amountPerPayment,
          totalPayments,
          paymentFrequency,
          dueDate: form.firstDueDate,
        }),
      }
    );
    setShowResultsModal(false);
    setModalStep('results');
    onInstallmentCreated?.(response.data.id);
  } catch (err) {
    console.error('Installment creation failed:', err);
    setInstallmentError(
      err.message || 'Unable to create installment.'
    );
  } finally {
    setSavingInstallment(false);
  }
};

  const handleReset = () => {
    setForm({
      purchaseName: '',
      purchaseAmount: '',
      installmentCount: '',
      firstDueDate: '',
    });

    setFieldErrors({});
    setPaymentFrequency('monthly');
    setProvider('');
    setInstallmentError('');
    setResult(null);
    setShowResultsModal(false);
    setModalStep('results');
  };

  if (loading) {
    return <p>Loading your financial information...</p>;
  }

  return (
    <div className="simulator-page">
      <div className="module-heading">
        <div>
          <h2>Purchase Simulator</h2>
          <p>
            Evaluate a possible BNPL purchase against your existing dated cash flows.
          </p>
        </div>

        <span className="demo-label">HYPOTHETICAL</span>
      </div>

      {error && (
  <div className="error-message" role="alert">
    <p>{error}</p>

    {loadError && (
      <button
        className="text-button"
        onClick={loadFinancialData}
        disabled={loading}
      >
        {loading ? 'Retrying...' : 'Retry'}
      </button>
    )}
  </div>
)}

    {!loadError && (
    <>
      <div className="simulator-notice">
        <strong>Purchase Planning</strong>
        <p>
          Evaluate a proposed payment schedule against your recorded future
          income, expenses, and existing installment payments.
          Purchases linked to your Wishlist can be saved as installments
          when they maintain your minimum reserve limit.
        </p>
      </div>

      <div
        className={`simulator-balance-card ${
          currentProjectedBalance < 0
            ? 'balance-danger'
            : currentProjectedBalance < reserveLimit
              ? 'balance-warning'
              : 'balance-healthy'
        }`}
      >
        <span>Baseline Balance at Projection End</span>

        <strong>{formatCurrency(currentProjectedBalance)}</strong>

        <small>
          Minimum reserve limit: {formatCurrency(reserveLimit)}
        </small>

        <div className="balance-status-label">
          {currentProjectedBalance < 0
            ? 'Insufficient Funds'
            : currentProjectedBalance < reserveLimit
              ? 'Below Minimum Reserve'
              : 'Healthy Balance'}
        </div>
      </div>

      <div className="form-card simulator-form-card">
        <h3>Purchase Details</h3>
        <p className="projection-description">
          Enter the details of the purchase you want to evaluate.
        </p>

        <form onSubmit={handleSimulation} noValidate>
          <div className="form-grid">
            <label>
              Purchase Name
              <input
                type="text"
                name="purchaseName"
                value={form.purchaseName}
                onChange={handleChange}
                placeholder="e.g. New Smartphone"
                className={fieldErrors.purchaseName ? 'field-invalid' : ''}
                aria-invalid={Boolean(fieldErrors.purchaseName)}
              />
              {fieldErrors.purchaseName && (
                <span className="field-error">{fieldErrors.purchaseName}</span>
              )}
            </label>

            <label>
              Total Purchase Amount (₱)
              <input
                type="number"
                name="purchaseAmount"
                value={form.purchaseAmount}
                onChange={handleChange}
                min="0.01"
                step="0.01"
                placeholder="e.g. 12000"
                className={fieldErrors.purchaseAmount ? 'field-invalid' : ''}
                aria-invalid={Boolean(fieldErrors.purchaseAmount)}
              />
              {fieldErrors.purchaseAmount && (
                <span className="field-error">{fieldErrors.purchaseAmount}</span>
              )}
            </label>

            <label>
              Number of Installments

              <div className="installment-input-wrapper">
                <input
                  type="number"
                  name="installmentCount"
                  value={form.installmentCount}
                  onChange={handleChange}
                  min="1"
                  max="60"
                  step="1"
                  placeholder="Enter number"
                  className={fieldErrors.installmentCount ? 'field-invalid' : ''}
                  aria-invalid={Boolean(fieldErrors.installmentCount)}
                />

                <span>
                  {Number(form.installmentCount) === 1
                    ? 'Installment'
                    : 'Installments'}
                </span>
              </div>

              {fieldErrors.installmentCount && (
                <span className="field-error">{fieldErrors.installmentCount}</span>
              )}
            </label>

            <label>
              Payment Frequency

              <div className="payment-frequency-control">
                <CustomDropdown
                  value={paymentFrequency}
                  options={[
                    { value: 'weekly', label: 'Weekly' },
                    { value: 'biweekly', label: 'Every two weeks' },
                    { value: 'monthly', label: 'Monthly' },
                  ]}
                  onChange={(value) => {
                    setPaymentFrequency(value);
                    setResult(null);
                  }}
                />
              </div>

              <small className="installment-frequency-note">
                Payments are scheduled {
                  paymentFrequency === 'weekly'
                    ? 'every week.'
                    : paymentFrequency === 'biweekly'
                      ? 'every two weeks.'
                      : 'every month.'
                }
              </small>
            </label>

            <label>
              First Payment Due Date
              <DatePicker
                selected={
                  form.firstDueDate
                    ? new Date(`${form.firstDueDate}T00:00:00`)
                    : null
                }
                onChange={handleFirstDueDateChange}
                minDate={new Date()}
                dateFormat="MM/dd/yyyy"
                placeholderText="Select first payment due date"
                className={`duewise-datepicker ${
                  fieldErrors.firstDueDate ? 'field-invalid' : ''
                }`}
                calendarClassName="duewise-calendar"
                showPopperArrow={false}
              />
              {fieldErrors.firstDueDate && (
                <span className="field-error">{fieldErrors.firstDueDate}</span>
              )}
            </label>
          </div>

          <div className="form-actions">
            <button
              type="button"
              className="secondary-button"
              onClick={handleReset}
            >
              Reset
            </button>

            <button type="submit" className="primary-button" disabled={simulationLoading}>
              {simulationLoading ? 'Calculating...' : 'Simulate Purchase'}
            </button>
          </div>
        </form>
      </div>

      {result && showResultsModal && (
        <div className="simulator-results-modal-overlay">
          <div className="simulator-results-modal">
            <div className="simulator-results-modal-header">
              <span>
                {modalStep === 'results'
                  ? 'Purchase Simulation'
                  : 'Save as Installment'}
              </span>
              <button
                type="button"
                className="simulator-results-close"
                onClick={() => setShowResultsModal(false)}
              >
                ×
              </button>
            </div>

            {modalStep === 'results' ? (
              <div className="form-card">
                <h3>Simulation Results</h3>

            <p className="simulator-purchase-name">
              {form.purchaseName}
            </p>

            <div className="simulator-result-grid">
              <div className="module-stat">
                <span>Total Purchase Amount</span>
                <strong>{formatCurrency(result.purchaseAmount)}</strong>
              </div>

              <div className="module-stat">
                <span>Average Payment per Installment</span>
                <strong>
                  {formatCurrency(result.paymentPerInstallment)}
                </strong>
              </div>

              <div className="module-stat">
                <span>Number of Payments</span>
                <strong>{result.installmentCount}</strong>
              </div>
            </div>

            <div className={`financial-status ${result.status.className}`}>
              <strong>{result.status.label}</strong>
              <span>{result.status.description}</span>
            </div>
            
          <div className="projection-breakdown">
            <div>
              <span>
                Baseline Balance at Projection End
                {result.baselineProjectionEndDate &&
                  ` (${result.baselineProjectionEndDate})`}
              </span>

              <strong>
                {formatCurrency(result.baselineProjectedBalance)}
              </strong>
            </div>

            <div>
              <span>First Scheduled Installment</span>
              <strong className="projection-negative">
                - {formatCurrency(result.firstPaymentAmount)}
              </strong>
            </div>

            <div className="projection-total">
              <span>Balance After First Payment</span>
              <strong>
                {formatCurrency(result.projectedBalanceAfterPayment)}
              </strong>
            </div>

            <div>
              <span>
                Lowest Balance During Projection Period
              </span>
              <strong>
                {formatCurrency(result.lowestProjectedBalance)}
              </strong>
            </div>

            <div>
              <span>Minimum Reserve Limit</span>
              <strong>
                {formatCurrency(reserveLimit)}
              </strong>
            </div>

            {result.lowestProjectedBalance < reserveLimit && (
              <div className="projection-balance-negative">
                <span>Amount Below Reserve Limit</span>
                <strong>
                  {formatCurrency(
                    reserveLimit - result.lowestProjectedBalance
                  )}
                </strong>
              </div>
            )}

            <div
              className={
                result.remainingBalanceAfterPurchase < 0
                  ? 'projection-balance-negative'
                  : result.remainingBalanceAfterPurchase > 0
                  ? 'projection-balance-positive'
                  : 'projection-balance-zero'
              }
            >
              <span>Balance If Entire Purchase Is Paid Now</span>
              <strong>
                {formatCurrency(result.remainingBalanceAfterPurchase)}
              </strong>
            </div>
          </div>

          <div className="simulator-schedule-card">
            <h3>Projected Installment Schedule</h3>
            <p className="projection-description">
              Review your estimated balance after each scheduled payment.
            </p>

            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Payment</th>
                    <th>Due Date</th>
                    <th>Payment Amount</th>
                    <th>Projected Balance</th>
                    <th>Status</th>
                  </tr>
                </thead>

                <tbody>
                  {result.paymentSchedule.map((payment) => {
                    const [year, month, day] = payment.dueDate.split('-');

                    const formattedDate = new Date(
                      Number(year),
                      Number(month) - 1,
                      Number(day)
                    ).toLocaleDateString('en-PH', {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                    });

                    return (
                      <tr key={payment.paymentNumber}>
                        <td>Payment {payment.paymentNumber}</td>
                        <td>{formattedDate}</td>
                        <td>{formatCurrency(payment.paymentAmount)}</td>
                        <td>{formatCurrency(payment.projectedBalance)}</td>
                        <td>
                          <span
                            className={
                              payment.projectedBalance < 0
                                ? 'status-danger'
                                : payment.projectedBalance < reserveLimit
                                ? 'status-warning'
                                : 'status-paid'
                            }
                          >
                            {payment.projectedBalance < 0
                              ? 'Insufficient'
                              : payment.projectedBalance < reserveLimit
                              ? 'Below Reserve'
                              : 'Healthy'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          <p className="simulator-disclaimer">
            This simulation includes your recorded future income, expenses, and
            installment obligations. It assumes the proposed plan has no
            additional interest or fees; actual provider terms may differ.
          </p>
              <div className="form-actions simulator-modal-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setShowResultsModal(false)}
              >
                Close
              </button>

              {wishlistProduct?.wishlistItemId &&
                Number(result.lowestProjectedBalance) >= Number(result.reserveLimit) && (
                  <button
                    type="button"
                    className="primary-button"
                    onClick={() => {
                      setInstallmentError('');
                      setModalStep('save');
                    }}
                  >
                    Continue to Save Installment →
                  </button>
                )}
            </div>
          </div>
                ) : wishlistProduct?.wishlistItemId ? (
          <>
            <section className="simulator-save-card">
              <div className="simulator-save-header">
                <div className="simulator-save-icon" aria-hidden="true">
                  <span>↗</span>
                </div>

                <div>
                  <span className="simulator-save-eyebrow">
                    WISHLIST ACTION
                  </span>
                  <h3>Save as Installment</h3>
                  <p>
                    Turn this planned purchase into a tracked installment
                    and monitor your upcoming payments in DueWise.
                  </p>
                </div>
              </div>

              {Number(result.lowestProjectedBalance) >=
              Number(result.reserveLimit) ? (
                <div className="simulator-save-content">
                  <div className="simulator-save-affordability">
                    <span className="simulator-save-status-dot" />
                    <div>
                      <strong>Eligible for installment tracking</strong>
                      <small>
                        Your projected balance stays above your minimum
                        reserve limit.
                      </small>
                    </div>
                  </div>

                  <div className="simulator-provider-field">
                    <label htmlFor="simulator-provider">
                      BNPL Provider
                    </label>

                    <input
                      id="simulator-provider"
                      type="text"
                      value={provider}
                      onChange={(event) => {
                        setProvider(event.target.value);
                        setInstallmentError('');
                      }}
                      placeholder="e.g. Atome, BillEase, SPayLater"
                      disabled={savingInstallment}
                      aria-invalid={Boolean(installmentError)}
                      aria-describedby={
                        installmentError
                          ? 'simulator-installment-error'
                          : 'simulator-provider-help'
                      }
                    />

                    <small id="simulator-provider-help">
                      Enter the provider you will use for this purchase.
                    </small>
                  </div>

                  {installmentError && (
                    <div
                      id="simulator-installment-error"
                      className="simulator-installment-error"
                      role="alert"
                      aria-live="polite"
                    >
                      <strong>Unable to save installment</strong>
                      <span>{installmentError}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    className="simulator-save-button"
                    onClick={handleCreateInstallment}
                    disabled={
                      savingInstallment ||
                      !provider.trim()
                    }
                  >
                    {savingInstallment ? (
                      <>
                        <span className="simulator-save-spinner" />
                        Saving installment...
                      </>
                    ) : (
                      <>
                        Save as Installment
                        <span aria-hidden="true">→</span>
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <div
                  className="simulator-save-blocked"
                  role="alert"
                >
                  <strong>Installment saving is unavailable</strong>
                  <p>
                    This purchase falls below your minimum reserve limit.
                    Adjust your purchase amount or payment schedule and
                    simulate again before saving.
                  </p>
                </div>
              )}
                </section>
            <div className="form-actions simulator-modal-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => {
                  setInstallmentError('');
                  setModalStep('results');
                }}
                disabled={savingInstallment}
              >
                ← Back to Results
              </button>
            </div>
          </>
        ) : null}
        </div>
      </div>
      )}
      </>
      )}
      <Footer />
    </div>
  );
}

export default PurchaseSimulator;
