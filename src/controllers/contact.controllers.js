import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/apiError.js";
import { Contact } from "../models/contact.models.js";
import { ApiResponse } from "../utils/apiResponse.js";

const submitContactForm = asyncHandler(async (req, res) => {
  const { name, email, subject, message } = req.body;

  if (!name?.trim() || !email?.trim() || !subject?.trim() || !message?.trim()) {
    throw new ApiError(400, "All fields are required");
  }

  const contact = await Contact.create({
    name,
    email,
    subject,
    message
  });

  if (!contact) {
    throw new ApiError(500, "Something went wrong while saving contact details");
  }

  return res
    .status(201)
    .json(new ApiResponse(201, contact, "Message submitted successfully!"));
});

export { submitContactForm };
