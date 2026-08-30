-- ==============================================================================
-- ReliefPulse: Emergency & Crisis Need Assessment Database Schema (v2.0)
-- Includes Dispatch Scheduling, In-Transit Tracking & Photo Galleries
-- Compatible with MySQL 5.7+ / MariaDB 10.2+ (Standard cPanel phpMyAdmin Import)
-- ==============================================================================

SET FOREIGN_KEY_CHECKS = 0;
SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
SET time_zone = "+00:00";

-- ------------------------------------------------------------------------------
-- 1. Table: needs (Core records of requests, needs & dispatch metadata)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `needs` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `reference_code` VARCHAR(32) NOT NULL UNIQUE,
  `title` VARCHAR(255) NOT NULL,
  `category` ENUM('lights', 'food', 'rescue', 'shelter', 'items', 'sanitation', 'other') NOT NULL DEFAULT 'other',
  `urgency` ENUM('CRITICAL', 'HIGH', 'MEDIUM', 'LOW') NOT NULL DEFAULT 'HIGH',
  `status` ENUM('OPEN', 'SCHEDULED', 'IN_PROGRESS', 'PARTIALLY_FULFILLED', 'FULFILLED') NOT NULL DEFAULT 'OPEN',
  `verification` ENUM('UNVERIFIED', 'COMMUNITY_VERIFIED', 'OFFICIAL_VERIFIED') NOT NULL DEFAULT 'UNVERIFIED',
  `description` TEXT NOT NULL,
  `people_count` INT NOT NULL DEFAULT 1,
  `vulnerable_groups` VARCHAR(255) NULL,
  `cover_image` VARCHAR(500) NULL,
  
  -- Location & Optional Map Coordinates
  `location_address` TEXT NOT NULL,
  `location_precision` ENUM('EXACT', 'TENTATIVE_500', 'TENTATIVE_2000') NOT NULL DEFAULT 'TENTATIVE_500',
  `latitude` DECIMAL(10, 7) NULL,
  `longitude` DECIMAL(10, 7) NULL,
  
  -- Contact & Requester Info
  `contact_name` VARCHAR(150) NOT NULL,
  `contact_phone` VARCHAR(80) NOT NULL,
  `contact_hidden` TINYINT(1) NOT NULL DEFAULT 0,
  
  -- Dispatch Scheduling & In-Transit Tracking
  `assigned_team` VARCHAR(150) NULL,
  `dispatch_status` ENUM('NONE', 'SCHEDULED', 'DISPATCHED_EN_ROUTE', 'ARRIVED', 'DELIVERED') NOT NULL DEFAULT 'NONE',
  `dispatch_scheduled_at` DATETIME NULL,
  `dispatched_at` DATETIME NULL,
  `estimated_arrival_at` DATETIME NULL,
  `dispatch_vehicle` VARCHAR(120) NULL,
  `dispatch_driver_contact` VARCHAR(120) NULL,
  `dispatch_notes` TEXT NULL,
  
  -- Fulfillment Tracking
  `fulfilled_at` DATETIME NULL,
  `fulfilled_by` VARCHAR(150) NULL,
  `fulfillment_resources` TEXT NULL,
  `fulfillment_remarks` TEXT NULL,
  `fulfillment_proof_image` VARCHAR(500) NULL,
  
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  
  INDEX idx_category (`category`),
  INDEX idx_urgency (`urgency`),
  INDEX idx_status (`status`),
  INDEX idx_dispatch (`dispatch_status`),
  INDEX idx_created_at (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 2. Table: need_items (Detailed itemization for each need: quantities, specs)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `need_items` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `need_id` INT NOT NULL,
  `item_name` VARCHAR(200) NOT NULL,
  `quantity` VARCHAR(80) NOT NULL,
  `unit` VARCHAR(50) NULL,
  `details` VARCHAR(255) NULL,
  `is_provided` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`need_id`) REFERENCES `needs`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 3. Table: need_images (Photo Attachments: Situation, Dispatch & Proof)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `need_images` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `need_id` INT NOT NULL,
  `image_url` VARCHAR(500) NOT NULL,
  `caption` VARCHAR(255) NULL,
  `stage` ENUM('REPORTED', 'DISPATCH', 'FULFILLMENT') NOT NULL DEFAULT 'REPORTED',
  `uploaded_by` VARCHAR(120) NOT NULL DEFAULT 'Requester',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`need_id`) REFERENCES `needs`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 4. Table: need_comments (Public, Volunteer, and Field Worker Updates)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `need_comments` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `need_id` INT NOT NULL,
  `author_name` VARCHAR(150) NOT NULL,
  `author_role` VARCHAR(100) NOT NULL DEFAULT 'Volunteer',
  `comment_text` TEXT NOT NULL,
  `image_url` VARCHAR(500) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`need_id`) REFERENCES `needs`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------------------------
-- 5. Table: need_followups (Official Responder / Admin / Dispatch Log History)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `need_followups` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `need_id` INT NOT NULL,
  `status_recorded` VARCHAR(50) NOT NULL,
  `assigned_team` VARCHAR(150) NULL,
  `action_note` TEXT NOT NULL,
  `updated_by` VARCHAR(150) NOT NULL DEFAULT 'Emergency Desk',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`need_id`) REFERENCES `needs`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;

-- ------------------------------------------------------------------------------
-- Initial Seed Data with Real Image URLs and Dispatch Schedules
-- ------------------------------------------------------------------------------
INSERT INTO `needs` 
(`id`, `reference_code`, `title`, `category`, `urgency`, `status`, `verification`, `description`, `people_count`, `vulnerable_groups`, `cover_image`, `location_address`, `location_precision`, `latitude`, `longitude`, `contact_name`, `contact_phone`, `assigned_team`, `dispatch_status`, `dispatch_scheduled_at`, `dispatched_at`, `estimated_arrival_at`, `dispatch_vehicle`, `dispatch_driver_contact`, `dispatch_notes`, `created_at`)
VALUES
(
  1, 
  'REQ-2026-801', 
  'Urgent: 8 High-Power Solar Floodlights & Generator for Cut-off Evacuation Shelter', 
  'lights', 
  'CRITICAL', 
  'SCHEDULED', 
  'OFFICIAL_VERIFIED', 
  'Grid power lines collapsed after severe storm. Over 65 evacuated villagers including small children are in total darkness at the local community hall. Need portable solar floodlights, rechargeable lanterns, and mobile charging stations for emergency communications.', 
  65, 
  '12 infants, 9 elderly, 3 pregnant mothers', 
  'https://images.unsplash.com/photo-1509391365360-2e959784a276?auto=format&fit=crop&w=900&q=80', 
  'Near Riverside Community School, Ward 4 (Tentative: ~300m North of Suspension Bridge)', 
  'TENTATIVE_500', 
  27.7125000, 
  85.3190000, 
  'Ramesh Sharma (Shelter Coordinator)', 
  '+977 9841-234567', 
  'Solar Nepal Volunteers Taskforce', 
  'SCHEDULED', 
  NOW() + INTERVAL 2 HOUR, 
  NULL, 
  NOW() + INTERVAL 4 HOUR, 
  '4WD Relief Truck (Ba 3 Kha 4412)', 
  'Driver Surendra (+977 9841-112233)', 
  'Loading 8 solar kits & 20 lanterns from central depot. Departing at 2:00 PM.', 
  NOW() - INTERVAL 3 HOUR
),
(
  2, 
  'REQ-2026-802', 
  'Inflatable Rescue Boat & Lifejackets for 4 Stranded Families in Submerged Area', 
  'rescue', 
  'CRITICAL', 
  'IN_PROGRESS', 
  'OFFICIAL_VERIFIED', 
  'Water level rose above 4 feet on ground floor. 18 people stranded on rooftops without dry access. Need rubber inflatable boat with outboard motor or trained oarsmen to ferry families to higher ground.', 
  18, 
  '4 children, 2 elderly needing mobility aid', 
  'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=900&q=80', 
  'Behind Old Rice Mill, Lower Ward 2 (Access blocked from East road; accessible via South embankment)', 
  'EXACT', 
  27.7258000, 
  85.3345000, 
  'Anita Shrestha', 
  '+977 9801-987654', 
  'Disaster Rescue Unit #3', 
  'DISPATCHED_EN_ROUTE', 
  NOW() - INTERVAL 2 HOUR, 
  NOW() - INTERVAL 1 HOUR, 
  NOW() + INTERVAL 30 MINUTE, 
  'Rescue Van & Boat Trailer (Unit 03)', 
  'Officer Karki (Radio VHF 145.500)', 
  'Boat launched from south levee. In transit across flooded section.', 
  NOW() - INTERVAL 5 HOUR
),
(
  3, 
  'REQ-2026-803', 
  'Clean Drinking Water (100 Jars) & Ready-to-Eat Dry Rations', 
  'food', 
  'HIGH', 
  'OPEN', 
  'COMMUNITY_VERIFIED', 
  'Municipal water supply pipeline cracked and contaminated. 40 households without drinking water for 36 hours. Require sealed 20L water jars, water purification tablets (Aquatabs), and dry food packages (beaten rice, biscuits, lentils).', 
  120, 
  'Children and senior citizens experiencing dehydration symptoms', 
  'https://images.unsplash.com/photo-1541888946425-d0fbb18086f6?auto=format&fit=crop&w=900&q=80', 
  'Temple Square Relief Point, Sector 7 (Tentative vicinity of Shiva Temple)', 
  'TENTATIVE_500', 
  27.7012000, 
  85.3080000, 
  'Kiran Maharjan (Youth Club Rep)', 
  '+977 9813-555123', 
  NULL, 
  'NONE', 
  NULL, 
  NULL, 
  NULL, 
  NULL, 
  NULL, 
  NULL, 
  NOW() - INTERVAL 7 HOUR
),
(
  4, 
  'REQ-2026-804', 
  'Essential Cold-Chain Insulin & Infant Formula Milk Powder', 
  'items', 
  'HIGH', 
  'IN_PROGRESS', 
  'OFFICIAL_VERIFIED', 
  'Two diabetic patients urgently require Lantus & Regular insulin with ice packs to maintain cold chain. Also urgently need 15 cans of infant formula milk (Stage 1 & 2) and sterile feeding bottles.', 
  8, 
  '2 diabetic patients, 4 infants under 1 yr', 
  'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?auto=format&fit=crop&w=900&q=80', 
  'Health Post Annex, Ward 9 Hilltop Road', 
  'EXACT', 
  27.7310000, 
  85.3120000, 
  'Nurse Sarita Thapa', 
  '+977 9851-443322', 
  'Medical Aid Volunteers Hub', 
  'DISPATCHED_EN_ROUTE', 
  NOW() - INTERVAL 3 HOUR, 
  NOW() - INTERVAL 45 MINUTE, 
  NOW() + INTERVAL 20 MINUTE, 
  'Emergency Motorbike Courier #08', 
  'Courier Sunil (+977 9851-998877)', 
  'Carrying insulated cooler box with 8 insulin pens and 15 formula cans.', 
  NOW() - INTERVAL 12 HOUR
),
(
  5, 
  'REQ-2026-805', 
  'Heavy Tarpaulins (30 pcs) & Waterproof Tents for Displaced Families', 
  'shelter', 
  'MEDIUM', 
  'PARTIALLY_FULFILLED', 
  'COMMUNITY_VERIFIED', 
  'Heavy rain continuing. 15 damaged roofs causing water leaks inside temporary shelters. Tarpaulins (size 18x24 ft) and nylon ropes needed to secure living quarters.', 
  45, 
  '7 families', 
  'https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&w=900&q=80', 
  'Public Sports Ground Campsite, Tent Sector B', 
  'EXACT', 
  27.6950000, 
  85.3280000, 
  'Bikash Gurung', 
  '+977 9849-887766', 
  'Rotary Relief Taskforce', 
  'DISPATCHED_EN_ROUTE', 
  NOW() - INTERVAL 4 HOUR, 
  NOW() - INTERVAL 2 HOUR, 
  NOW() + INTERVAL 45 MINUTE, 
  'Rotary Pickup Van (Pradesh 3-01)', 
  'Volunteer Bikram', 
  '15 tarpaulins already delivered; remaining 15 tarpaulins en route.', 
  NOW() - INTERVAL 1 DAY
),
(
  6, 
  'REQ-2026-806', 
  'Emergency Solar Lighting & Mobile Charging Kits for Red Cross Camp', 
  'lights', 
  'LOW', 
  'FULFILLED', 
  'OFFICIAL_VERIFIED', 
  'Emergency medical triage tent needed 24/7 lighting and charging for field radios. 4 solar light kits delivered and installed successfully.', 
  30, 
  'Medical staff and emergency triage patients', 
  'https://images.unsplash.com/photo-1508873696983-2df5293cb32f?auto=format&fit=crop&w=900&q=80', 
  'Red Cross Sub-Branch Office, Ward 1', 
  'EXACT', 
  27.7080000, 
  85.3410000, 
  'Dr. Praveen KC', 
  '+977 9802-112233', 
  'Solar Nepal Volunteers', 
  'DELIVERED', 
  NOW() - INTERVAL 2 DAY, 
  NOW() - INTERVAL 2 DAY, 
  NOW() - INTERVAL 1 DAY, 
  'Solar Van 02', 
  'Volunteer Team Leader Anil', 
  'Delivered directly to medical camp coordinator.', 
  NOW() - INTERVAL 2 DAY
);

-- Update the fulfilled record (#6) with closure details and proof photo
UPDATE `needs` SET 
  `fulfilled_at` = NOW() - INTERVAL 1 DAY,
  `fulfilled_by` = 'Solar Nepal Volunteers & Youth Action',
  `fulfillment_resources` = '4x 100W Solar Panels, 8 LED tube lamps, 2 battery inverter hubs',
  `fulfillment_remarks` = 'Installed and fully operational. Camp has uninterrupted power for field radios and patient examination.',
  `fulfillment_proof_image` = 'https://images.unsplash.com/photo-1508873696983-2df5293cb32f?auto=format&fit=crop&w=900&q=80'
WHERE `id` = 6;

-- Insert detailed items
INSERT INTO `need_items` (`need_id`, `item_name`, `quantity`, `unit`, `details`) VALUES
(1, 'Heavy-Duty Solar Floodlights (50W-100W)', '8', 'units', 'With pole mounts or tripods'),
(1, 'Portable Rechargeable LED Lanterns', '20', 'pieces', 'USB rechargeable'),
(1, 'Solar Mobile Charging Hub / Power Bank (30000mAh)', '4', 'units', 'For emergency contact phones'),
(2, 'Inflatable Rescue Boat with Oars / Motor', '1', 'boat', 'Capacity 6-8 persons minimum'),
(2, 'Life Jackets (Adult + Child sizes)', '18', 'vests', '12 adult, 6 child sizes'),
(2, 'Heavy Waterproof Flashlights & Batteries', '6', 'units', 'For night navigation'),
(3, 'Sealed 20-Liter Drinking Water Jars', '100', 'jars', 'Clean mineral water'),
(3, 'Water Purification Tablets (Aquatabs)', '500', 'tablets', 'For boiling/filtering local water'),
(3, 'Dry Food Family Packs (Rations)', '40', 'packs', 'Ready to eat noodles, beaten rice, roasted grams'),
(4, 'Lantus Long-Acting Insulin (100 IU/ml)', '4', 'pens', 'Must be kept in ice thermos'),
(4, 'Rapid-Acting Regular Insulin', '4', 'vials', 'Cold chain storage required'),
(4, 'Infant Formula Milk Powder (Stage 1)', '15', 'cans', '400g sealed cans'),
(5, 'Heavy Duty Waterproof Tarpaulins (18x24 ft)', '30', 'sheets', 'With metal eyelets'),
(5, 'Nylon Ropes (10mm thick)', '10', 'rolls', '50 meters each roll'),
(6, 'Solar LED Lighting Kit', '4', 'sets', 'Delivered & installed');

-- Insert Photo Gallery records
INSERT INTO `need_images` (`need_id`, `image_url`, `caption`, `stage`, `uploaded_by`) VALUES
(1, 'https://images.unsplash.com/photo-1509391365360-2e959784a276?auto=format&fit=crop&w=900&q=80', 'Community hall with fallen power lines outside', 'REPORTED', 'Ramesh Sharma'),
(1, 'https://images.unsplash.com/photo-1513836279014-a89f7a76ae86?auto=format&fit=crop&w=900&q=80', 'Temporary shelter room in darkness', 'REPORTED', 'Volunteer Rohan'),
(2, 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=900&q=80', 'Flooded ground floor and submerged roadway', 'REPORTED', 'Anita Shrestha'),
(2, 'https://images.unsplash.com/photo-1541888946425-d0fbb18086f6?auto=format&fit=crop&w=900&q=80', 'Inflatable rescue craft being prepared for launch', 'DISPATCH', 'Rescue Unit 03'),
(3, 'https://images.unsplash.com/photo-1541888946425-d0fbb18086f6?auto=format&fit=crop&w=900&q=80', 'Broken pipeline and water collection point', 'REPORTED', 'Kiran Maharjan'),
(4, 'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?auto=format&fit=crop&w=900&q=80', 'Insulin vials packed inside cold-chain thermos', 'DISPATCH', 'Nurse Sarita'),
(5, 'https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&w=900&q=80', 'Leaking tarp roof at temporary campsite', 'REPORTED', 'Bikash Gurung'),
(6, 'https://images.unsplash.com/photo-1508873696983-2df5293cb32f?auto=format&fit=crop&w=900&q=80', 'Mounted solar panels and LED floodlights operational', 'FULFILLMENT', 'Solar Nepal Volunteers');

-- Insert initial comments
INSERT INTO `need_comments` (`need_id`, `author_name`, `author_role`, `comment_text`, `image_url`, `created_at`) VALUES
(1, 'Volunteer Rohan', 'Volunteer', 'I am organizing 4 solar lanterns from our community warehouse. Leaving in 45 minutes.', NULL, NOW() - INTERVAL 2 HOUR),
(1, 'Sita Adhikari', 'Donor / Provider', 'We have 2 generator sets available at Kupondole depot. Please let us know if fuel is available.', NULL, NOW() - INTERVAL 1 HOUR),
(2, 'Officer Karki (Disaster Response)', 'Official Responder', 'Boat team has crossed the lower bridge. Approaching via southern bank. Contact Anita on radio channel 3.', 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=900&q=80', NOW() - INTERVAL 3 HOUR),
(3, 'Youth Club volunteer', 'Volunteer', 'Local spring water is muddy. Clean jars are urgently needed before dusk.', NULL, NOW() - INTERVAL 4 HOUR);

-- Insert initial follow-up log
INSERT INTO `need_followups` (`need_id`, `status_recorded`, `assigned_team`, `action_note`, `updated_by`, `created_at`) VALUES
(1, 'SCHEDULED', 'Solar Nepal Volunteers Taskforce', 'Dispatch scheduled for 2:00 PM via 4WD Truck (Ba 3 Kha 4412). ETA: 4:00 PM.', 'Relief Desk Admin', NOW() - INTERVAL 3 HOUR),
(2, 'IN_PROGRESS', 'Disaster Rescue Unit #3', 'Dispatched rubber boat team with 6 rescue personnel and lifejackets. In transit.', 'Emergency Dispatcher', NOW() - INTERVAL 4 HOUR),
(4, 'IN_PROGRESS', 'Medical Aid Volunteers Hub', 'Insulin sourced from Central Pharmacy in cool box. Dispatched via motorbike courier Sunil.', 'Dr. KC (Coordinator)', NOW() - INTERVAL 10 HOUR),
(6, 'FULFILLED', 'Solar Nepal Volunteers', 'Successfully delivered and mounted solar fixtures. Full closure approved.', 'Relief Admin', NOW() - INTERVAL 1 DAY);
