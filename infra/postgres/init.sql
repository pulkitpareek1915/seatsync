-- runs once when the postgres volume is first created
-- one database per service
CREATE DATABASE auth_db;
CREATE DATABASE booking_db;
CREATE DATABASE payment_db;