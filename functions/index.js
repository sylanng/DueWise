
const {initializeApp} = require("firebase-admin/app");
const {getAuth} = require("firebase-admin/auth");
const {onCall, HttpsError} = require("firebase-functions/v2/https");
const {setGlobalOptions} = require("firebase-functions");

initializeApp();

setGlobalOptions({maxInstances: 5});

exports.checkPhoneRegistered = onCall(
    {maxInstances: 5},
    async (request) => {
      const phoneNumber = request.data && request.data.phoneNumber;

      // Validate the phone number format (E.164).
      if (
        typeof phoneNumber !== "string" ||
      !/^\+[1-9]\d{7,14}$/.test(phoneNumber)
      ) {
        throw new HttpsError(
            "invalid-argument",
            "Please provide a valid phone number.",
        );
      }

      try {
        await getAuth().getUserByPhoneNumber(phoneNumber);

        return {registered: true};
      } catch (error) {
        if (error.code === "auth/user-not-found") {
          return {registered: false};
        }

        console.error("Phone account lookup failed:", error);

        throw new HttpsError(
            "internal",
            "Unable to check the phone number. Please try again.",
        );
      }
    },
);
