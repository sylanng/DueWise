
import { auth } from "./firebase";

// Backend API URL
const API_URL =
  import.meta.env.VITE_API_URL || "http://127.0.0.1:5000";

// Reusable API request function

const apiRequest = async (endpoint, options = {}) => {
  const totalStart = performance.now();

  try {
    const currentUser = auth.currentUser;

    const tokenStart = performance.now();

    const token = currentUser
      ? await currentUser.getIdToken()
      : null;

    const tokenTime = performance.now() - tokenStart;

    const isFormData = options.body instanceof FormData;

    const headers = {
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      ...options.headers,
    };

    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const fetchStart = performance.now();

    const response = await fetch(`${API_URL}${endpoint}`, {
      ...options,
      headers,
    });

    const fetchTime = performance.now() - fetchStart;

    const responseText = await response.text();
    let data = {};

    if (responseText) {
      try {
        data = JSON.parse(responseText);
      } catch {
        data = { message: responseText };
      }
    }

    if (!response.ok) {
      throw new Error(
        data.message || `API request failed with status ${response.status}.`
      );
    }

    console.table({
      endpoint,
      firebaseTokenMs: tokenTime.toFixed(2),
      backendFetchMs: fetchTime.toFixed(2),
      totalMs: (performance.now() - totalStart).toFixed(2),
    });

    return data;
  } catch (error) {
    console.error("API Request Error:", error.message);
    throw error;
  }
};

export default apiRequest;
