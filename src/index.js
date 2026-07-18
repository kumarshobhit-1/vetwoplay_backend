import "./loadEnv.js"
import connectDB from "./db/index.js"
import {app} from "./app.js"

connectDB()
.then(() => {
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