import mongoose from "mongoose";

// user shape in database
const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    password: { type: String, required: true },

    settings: {
      autoSubmit: { type: Boolean, default: false }, // the agent may press Submit after approval. Off for everyone
    },

    // demo accounts only: MongoDB deletes the user when expiresAt passes
    isDemo: { type: Boolean, default: false },
    expiresAt: { type: Date },
  },
  { timestamps: true }
);

userSchema.index({ isDemo: 1, expiresAt: 1 }); // count active demos
userSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model("User", userSchema);
