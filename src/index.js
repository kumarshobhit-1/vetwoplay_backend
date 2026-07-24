import "./loadEnv.js"
import connectDB from "./db/index.js"
import {app} from "./app.js"

connectDB()
.then(async () => {
    try {
        const { User } = await import("./models/user.models.js");
        const { Video } = await import("./models/video.models.js");

        // Auto-configure default field for existing users
        await User.updateMany(
            { hasChannel: { $exists: false } },
            { $set: { hasChannel: false } }
        );

        // Auto-activate hasChannel for any user who has uploaded videos
        const activeOwners = await Video.distinct("owner");
        if (activeOwners.length > 0) {
            const result = await User.updateMany(
                { 
                    _id: { $in: activeOwners }, 
                    hasChannel: { $ne: true } 
                },
                { $set: { hasChannel: true } }
            );
            if (result.modifiedCount > 0) {
                console.log(`[Migration] Activated channel status for ${result.modifiedCount} users who have uploaded videos.`);
            }
        }
    } catch (migErr) {
        console.error("[Migration] Error running database migration:", migErr);
    }

    app.on("error", (error) => {
        console.log("error", error);
        throw error
    })
    app.listen(process.env.PORT || 8000, () => {
        console.log(`server is runnimg at : http://localhost:${process.env.PORT}`);        
    })
})
.catch((err) => {
    console.log("Mongo DB connection failed !!", err);
})