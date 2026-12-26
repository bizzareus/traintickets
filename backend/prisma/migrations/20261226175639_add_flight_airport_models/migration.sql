-- CreateTable
CREATE TABLE "airport" (
    "iata" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "state" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "airport_pkey" PRIMARY KEY ("iata")
);

-- CreateTable
CREATE TABLE "station_airport_map" (
    "station_code" TEXT NOT NULL,
    "airport_iata" TEXT NOT NULL,

    CONSTRAINT "station_airport_map_pkey" PRIMARY KEY ("station_code")
);

-- CreateTable
CREATE TABLE "flight_api_session" (
    "id" TEXT NOT NULL,
    "jwt" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,
    "source" TEXT,

    CONSTRAINT "flight_api_session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "flight_booking_lead" (
    "id" TEXT NOT NULL,
    "mobile" TEXT NOT NULL,
    "origin_airport_iata" TEXT NOT NULL,
    "destination_airport_iata" TEXT NOT NULL,
    "travel_date" DATE NOT NULL,
    "quoted_fare" INTEGER NOT NULL,
    "airline" TEXT NOT NULL,
    "flight_numbers" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "flight_booking_lead_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "station_airport_map_airport_iata_idx" ON "station_airport_map"("airport_iata");

-- CreateIndex
CREATE INDEX "flight_booking_lead_created_at_idx" ON "flight_booking_lead"("created_at");

-- CreateIndex
CREATE INDEX "flight_booking_lead_mobile_idx" ON "flight_booking_lead"("mobile");

-- AddForeignKey
ALTER TABLE "station_airport_map" ADD CONSTRAINT "station_airport_map_airport_iata_fkey" FOREIGN KEY ("airport_iata") REFERENCES "airport"("iata") ON DELETE RESTRICT ON UPDATE CASCADE;
