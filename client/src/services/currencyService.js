
const CURRENCY_API_URL = 'https://api.frankfurter.dev/v2';

export const getUsdToPhpRate = async () => {
  const response = await fetch(
    `${CURRENCY_API_URL}/rate/USD/PHP`
  );

  if (!response.ok) {
    throw new Error('Unable to retrieve the latest USD to PHP exchange rate.');
  }

  const data = await response.json();

  if (!data.rate || !Number.isFinite(data.rate)) {
    throw new Error('Invalid exchange rate received.');
  }

  return {
    rate: data.rate,
    date: data.date,
  };
};
