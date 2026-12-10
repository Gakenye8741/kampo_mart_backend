import { drizzle } from "drizzle-orm/node-postgres";
import { Client } from "pg";
import * as schema from "./schema" 
import "dotenv/config"


export const client = new Client({
   connectionString: process.env.DATABASE_URL as string,
})

const main = async ()=>{
  await client.connect(),
   console.log("Connection Established");
}

main().catch(console.error);

const db = drizzle(client,{schema,logger:true});

export default db;