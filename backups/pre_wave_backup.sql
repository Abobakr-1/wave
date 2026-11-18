-- MySQL dump 10.13  Distrib 8.4.11, for Win64 (x86_64)
--
-- Host: localhost    Database: employee_monitoring
-- ------------------------------------------------------
-- Server version	8.4.11

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Current Database: `employee_monitoring`
--

CREATE DATABASE /*!32312 IF NOT EXISTS*/ `employee_monitoring` /*!40100 DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci */ /*!80016 DEFAULT ENCRYPTION='N' */;

USE `employee_monitoring`;

--
-- Table structure for table `activity_event`
--

DROP TABLE IF EXISTS `activity_event`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `activity_event` (
  `event_ID` bigint NOT NULL AUTO_INCREMENT,
  `emp_ID` int NOT NULL,
  `activity_type_ID` int NOT NULL,
  `start_time` datetime NOT NULL,
  `end_time` datetime DEFAULT NULL,
  `duration_seconds` int DEFAULT NULL,
  `created_at` datetime DEFAULT CURRENT_TIMESTAMP,
  `camera_ID` int NOT NULL,
  PRIMARY KEY (`event_ID`),
  KEY `emp_ID` (`emp_ID`),
  KEY `activity_type_ID` (`activity_type_ID`),
  KEY `fk_activity_camera` (`camera_ID`),
  CONSTRAINT `activity_event_ibfk_1` FOREIGN KEY (`emp_ID`) REFERENCES `employee` (`emp_ID`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `activity_event_ibfk_2` FOREIGN KEY (`activity_type_ID`) REFERENCES `activity_type` (`activity_type_ID`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_activity_camera` FOREIGN KEY (`camera_ID`) REFERENCES `camera` (`camera_ID`)
) ENGINE=InnoDB AUTO_INCREMENT=10 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `activity_event`
--

LOCK TABLES `activity_event` WRITE;
/*!40000 ALTER TABLE `activity_event` DISABLE KEYS */;
INSERT INTO `activity_event` VALUES (1,1,1,'2026-10-05 21:43:37','2026-10-05 21:44:37',60,'2026-10-05 21:43:36',1),(2,1,1,'2026-10-06 11:37:06','2026-10-06 11:38:15',68,'2026-10-06 11:37:06',1),(3,1,1,'2026-10-06 11:38:32','2026-10-06 11:38:47',14,'2026-10-06 11:38:32',1),(4,1,3,'2026-10-06 11:38:47','2026-10-06 11:39:04',17,'2026-10-06 11:38:46',1),(5,1,1,'2026-10-06 11:39:04','2026-10-06 11:39:10',6,'2026-10-06 11:39:04',1),(6,1,1,'2026-11-10 20:04:19','2026-11-10 20:04:32',13,'2026-11-10 20:04:18',1),(7,1,1,'2026-11-10 20:05:33','2026-11-10 20:05:40',6,'2026-11-10 20:05:33',1),(8,1,3,'2026-11-10 20:05:40','2026-11-10 20:05:49',8,'2026-11-10 20:05:40',1),(9,1,1,'2026-11-10 20:05:49','2026-11-10 20:05:55',5,'2026-11-10 20:05:49',1);
/*!40000 ALTER TABLE `activity_event` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Temporary view structure for view `activity_report`
--

DROP TABLE IF EXISTS `activity_report`;
/*!50001 DROP VIEW IF EXISTS `activity_report`*/;
SET @saved_cs_client     = @@character_set_client;
/*!50503 SET character_set_client = utf8mb4 */;
/*!50001 CREATE VIEW `activity_report` AS SELECT 
 1 AS `event_ID`,
 1 AS `employee`,
 1 AS `camera_name`,
 1 AS `activity_name`,
 1 AS `start_time`,
 1 AS `end_time`,
 1 AS `duration_seconds`*/;
SET character_set_client = @saved_cs_client;

--
-- Table structure for table `activity_type`
--

DROP TABLE IF EXISTS `activity_type`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `activity_type` (
  `activity_type_ID` int NOT NULL AUTO_INCREMENT,
  `activity_name` varchar(100) NOT NULL,
  `description` text,
  PRIMARY KEY (`activity_type_ID`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `activity_type`
--

LOCK TABLES `activity_type` WRITE;
/*!40000 ALTER TABLE `activity_type` DISABLE KEYS */;
INSERT INTO `activity_type` VALUES (1,'Active','Employee is detected and looking at the screen'),(2,'Not Looking at Screen','Employee is detected but not looking at the screen'),(3,'Away','Employee is not detected by the camera');
/*!40000 ALTER TABLE `activity_type` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `camera`
--

DROP TABLE IF EXISTS `camera`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `camera` (
  `camera_ID` int NOT NULL AUTO_INCREMENT,
  `camera_name` varchar(100) NOT NULL,
  `status` varchar(30) DEFAULT 'offline',
  `location` varchar(150) DEFAULT NULL,
  `emp_ID` int NOT NULL,
  PRIMARY KEY (`camera_ID`),
  KEY `emp_ID` (`emp_ID`),
  CONSTRAINT `camera_ibfk_1` FOREIGN KEY (`emp_ID`) REFERENCES `employee` (`emp_ID`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `camera`
--

LOCK TABLES `camera` WRITE;
/*!40000 ALTER TABLE `camera` DISABLE KEYS */;
INSERT INTO `camera` VALUES (1,'ESP32-CAM-1','offline','Employee PC 1',1);
/*!40000 ALTER TABLE `camera` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `department`
--

DROP TABLE IF EXISTS `department`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `department` (
  `dep_ID` int NOT NULL AUTO_INCREMENT,
  `dep_name` varchar(100) NOT NULL,
  `dep_description` text,
  PRIMARY KEY (`dep_ID`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `department`
--

LOCK TABLES `department` WRITE;
/*!40000 ALTER TABLE `department` DISABLE KEYS */;
INSERT INTO `department` VALUES (1,'Cybersecurity','Cybersecurity department');
/*!40000 ALTER TABLE `department` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `employee`
--

DROP TABLE IF EXISTS `employee`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `employee` (
  `emp_ID` int NOT NULL AUTO_INCREMENT,
  `full_name` varchar(150) NOT NULL,
  `dep_ID` int NOT NULL,
  `job_title` varchar(100) DEFAULT NULL,
  `email` varchar(150) DEFAULT NULL,
  PRIMARY KEY (`emp_ID`),
  UNIQUE KEY `email` (`email`),
  KEY `dep_ID` (`dep_ID`),
  CONSTRAINT `employee_ibfk_1` FOREIGN KEY (`dep_ID`) REFERENCES `department` (`dep_ID`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `employee`
--

LOCK TABLES `employee` WRITE;
/*!40000 ALTER TABLE `employee` DISABLE KEYS */;
INSERT INTO `employee` VALUES (1,'Abobakr',1,'Employee','abobakr@monitoring.local');
/*!40000 ALTER TABLE `employee` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `user_account`
--

DROP TABLE IF EXISTS `user_account`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_account` (
  `user_ID` int NOT NULL AUTO_INCREMENT,
  `username` varchar(100) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `role` varchar(50) NOT NULL,
  `emp_ID` int DEFAULT NULL,
  PRIMARY KEY (`user_ID`),
  UNIQUE KEY `username` (`username`),
  UNIQUE KEY `emp_ID` (`emp_ID`),
  CONSTRAINT `user_account_ibfk_1` FOREIGN KEY (`emp_ID`) REFERENCES `employee` (`emp_ID`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `user_account`
--

LOCK TABLES `user_account` WRITE;
/*!40000 ALTER TABLE `user_account` DISABLE KEYS */;
/*!40000 ALTER TABLE `user_account` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Dumping routines for database 'employee_monitoring'
--

--
-- Current Database: `employee_monitoring`
--

USE `employee_monitoring`;

--
-- Final view structure for view `activity_report`
--

/*!50001 DROP VIEW IF EXISTS `activity_report`*/;
/*!50001 SET @saved_cs_client          = @@character_set_client */;
/*!50001 SET @saved_cs_results         = @@character_set_results */;
/*!50001 SET @saved_col_connection     = @@collation_connection */;
/*!50001 SET character_set_client      = utf8mb4 */;
/*!50001 SET character_set_results     = utf8mb4 */;
/*!50001 SET collation_connection      = utf8mb4_0900_ai_ci */;
/*!50001 CREATE ALGORITHM=UNDEFINED */
/*!50013 DEFINER=`root`@`localhost` SQL SECURITY DEFINER */
/*!50001 VIEW `activity_report` AS select `ae`.`event_ID` AS `event_ID`,`e`.`full_name` AS `employee`,`c`.`camera_name` AS `camera_name`,`at`.`activity_name` AS `activity_name`,date_format(`ae`.`start_time`,'%d/%m/%Y %H:%i:%s') AS `start_time`,date_format(`ae`.`end_time`,'%d/%m/%Y %H:%i:%s') AS `end_time`,`ae`.`duration_seconds` AS `duration_seconds` from (((`activity_event` `ae` join `employee` `e` on((`ae`.`emp_ID` = `e`.`emp_ID`))) join `camera` `c` on((`ae`.`camera_ID` = `c`.`camera_ID`))) join `activity_type` `at` on((`ae`.`activity_type_ID` = `at`.`activity_type_ID`))) */;
/*!50001 SET character_set_client      = @saved_cs_client */;
/*!50001 SET character_set_results     = @saved_cs_results */;
/*!50001 SET collation_connection      = @saved_col_connection */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-11-18 18:09:08
