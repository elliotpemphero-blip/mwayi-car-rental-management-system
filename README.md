# Mwayi Car Rental Management System (MCRMS)

**Project Status:** Planning and Requirements Preparation  
**Version:** 0.1  
**Business:** Mwayi Car Rentals  
**Location:** Blantyre, Malawi

## 1. Project Overview

The Mwayi Car Rental Management System (MCRMS) is a proposed web-based application designed to support the management of a small car rental business.

The system aims to bring essential rental operations into one centralized platform, helping the business manage its vehicles, customers, reservations, rental agreements, payments, and other operational activities.

The application will be designed to work across computers, tablets, and smartphones.

## 2. Background

Mwayi Car Rentals is a fictional small car rental business based in Blantyre, Malawi. For this project, the business is assumed to operate with two people and a fleet of fewer than ten vehicles.

As the business grows, managing rental operations using disconnected or manual processes may become increasingly difficult. This project explores how a centralized information system could improve record keeping, organization, and day-to-day operations.

The actual business processes and challenges will be validated during requirements gathering.

## 3. Problem Statement

Small car rental businesses need to keep track of vehicles, customers, reservations, rental periods, payments, and vehicle availability.

When these activities are managed through separate or manual records, there is a potential for:
- Inaccurate or duplicated records.
- Difficulty tracking vehicle availability.
- Booking conflicts.
- Delays in retrieving customer and rental information.
- Difficulty monitoring payments and outstanding balances.
- Limited visibility into overall business operations.

The proposed system will investigate these challenges and provide appropriate solutions based on the requirements identified.

## 4. Project Aim

To analyse, design, develop, and test a web-based Car Rental Management System that supports the efficient management of Mwayi Car Rentals' daily operations.

## 5. Project Objectives

1. Study and document the business processes and system requirements.
2. Design a suitable system architecture and database structure.
3. Develop a secure user authentication and access-control mechanism.
4. Provide vehicle and customer management functionality.
5. Implement a reservation and booking management process.
6. Support rental agreements and vehicle collection and return records.
7. Maintain payment and financial transaction records.
8. Provide useful operational reports.
9. Test the system to ensure that it meets its requirements.
10. Document the system throughout its development lifecycle.

## 6. Proposed System Users

The initial system is expected to support three user categories:

| User | Expected responsibilities |
|---|---|
| Administrator | Manage users, permissions, system settings, and business operations. |
| Employee | Manage customers, reservations, rentals, vehicle records, and payments according to assigned permissions. |
| Customer | View available vehicles, submit booking requests, and access relevant booking information. |

These roles and permissions will be refined during requirements analysis.

## 7. Proposed System Modules

The following modules are initial proposals and are subject to requirements validation:

- User Authentication and Management
- Dashboard
- Vehicle Management
- Customer Management
- Reservation and Booking Management
- Rental Agreement Management
- Vehicle Collection and Return Management
- Payment Management
- Vehicle Maintenance Management
- Reports and Analytics

## 8. Initial Scope

The initial system will focus on supporting the core operations of one small car rental business.

The proposed scope includes:
- Managing vehicle information and availability.
- Maintaining customer records.
- Receiving and processing booking requests.
- Approving or rejecting reservations manually.
- Managing rental agreements.
- Recording vehicle collections and returns.
- Recording payments and outstanding balances.
- Generating basic operational reports.

Customers will submit booking requests, while an authorized business operator will review and approve or reject them. A booking request will not automatically become a confirmed reservation.

The system will also need to check vehicle availability and prevent overlapping confirmed reservations.

## 9. Design Principles

The system will follow these guiding principles:

**Simplicity:** The initial solution should be practical and affordable for a business with two operators and fewer than ten vehicles.

**Scalability:** The architecture and database should allow the business to grow without requiring a complete system redesign.

**Security:** User access and permissions should protect business and customer information.

**Usability:** The application should be easy to understand and use across different devices.

**Maintainability:** The system should be organized so that future developers can understand, maintain, and extend it.

## 10. Development Approach

The project will follow the Software Development Life Cycle (SDLC), covering:

1. Project Initiation
2. Feasibility Study and Planning
3. Requirements Engineering
4. System Analysis and Design
5. Implementation
6. Testing
7. Deployment
8. Maintenance and Evaluation

Each phase will be documented, reviewed, and managed through GitHub.

## 11. Repository Structure

```text
mwayi-car-rental-management-system/
│
├── docs/
│   ├── 01-project-initiation/
│   ├── 02-feasibility-study/
│   ├── 03-requirements-analysis/
│   ├── 04-system-analysis/
│   ├── 05-system-design/
│   ├── 06-implementation/
│   ├── 07-testing/
│   ├── 08-deployment/
│   └── 09-maintenance/
│
├── backend/
├── database/
├── tests/
└── README.md
```

## 12. Current Project Status

The project is currently in its initial setup and planning stage.

Completed activities:
- Selected the project idea.
- Defined the fictional business context.
- Established the GitHub repository.
- Cloned the repository locally.
- Created the initial project folder structure.
- Prepared this README document.

Upcoming activities:
- Finalize the project proposal.
- Conduct a feasibility study.
- Identify stakeholders.
- Gather and analyse system requirements.
- Prepare the Software Requirements Specification (SRS).

## 13. Important Note

Mwayi Car Rentals is a fictional business used as the case study for this project. Its business profile and initial requirements are working assumptions that may be refined as the project progresses.

The technologies and detailed system architecture have not yet been finalized. They will be selected based on the requirements, feasibility study, and design decisions.

---

**Project:** Mwayi Car Rental Management System  
**Abbreviation:** MCRMS  
**Location:** Blantyre, Malawi