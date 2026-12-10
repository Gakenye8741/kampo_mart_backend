import { migrate } from "drizzle-orm/node-postgres/migrator";
import db, { client } from "./db";


async function migration(){
 await migrate(db,{migrationsFolder: __dirname + "/migrations"});
  await client.end();
  process.exit(0)

}

migration().catch((e)=>{
   console.log(e);
   process.exit(0)
})